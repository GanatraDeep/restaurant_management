import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AggregatorAccountDto,
  AggregatorAdjustmentDto,
  AggregatorPayoutDto,
  AggregatorPricesDto,
} from '@nodedr-restaurant/types';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { PrismaService } from '../../prisma/prisma.service';
import { round2 } from './split';

const n = (v: unknown) => (v == null ? 0 : Number(v));
const asDate = (d: string) => new Date(`${d}T00:00:00.000Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

function assertRange(from: string, to: string) {
  for (const d of [from, to])
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))
      throw new BadRequestException('from and to must be YYYY-MM-DD');
  if (to < from) throw new BadRequestException('"to" cannot be before "from"');
  if (Date.parse(to) - Date.parse(from) > 366 * 86_400_000)
    throw new BadRequestException('Choose a range of at most one year');
}

/**
 * Food apps entered by hand: the apps a branch sells on, their prices per
 * item, and the owner's reconciliation of what each app should pay against
 * what it did pay (adjustments for complaints, unpaid orders...; payouts).
 */
@Injectable()
export class ManualAggregatorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: BranchTimeService,
  ) {}

  // ---------------------------------------------------------------- Apps

  /** The branch's apps, with their item prices (the POS needs both). */
  async list(branchId: string) {
    const rows = await this.prisma.aggregatorAccount.findMany({
      where: { branchId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        prices: {
          select: { menuItemId: true, price: true, isAvailable: true },
        },
        _count: { select: { orders: true } },
      },
    });
    return rows.map(({ _count, prices, ...a }) => ({
      ...a,
      commissionPct: n(a.commissionPct),
      fixedFee: n(a.fixedFee),
      orderCount: _count.orders,
      prices: prices.map((p) => ({
        menuItemId: p.menuItemId,
        price: p.price == null ? null : n(p.price),
        isAvailable: p.isAvailable,
      })),
    }));
  }

  private async own(branchId: string, id: string) {
    const a = await this.prisma.aggregatorAccount.findFirst({
      where: { id, branchId },
    });
    if (!a) throw new NotFoundException('Food app not found');
    return a;
  }

  async create(branchId: string, dto: AggregatorAccountDto) {
    const last = await this.prisma.aggregatorAccount.aggregate({
      where: { branchId },
      _max: { sortOrder: true },
    });
    try {
      return await this.prisma.aggregatorAccount.create({
        data: {
          ...dto,
          branchId,
          sortOrder: dto.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
        },
      });
    } catch (e) {
      throw this.duplicate(e, dto.name);
    }
  }

  async update(branchId: string, id: string, dto: AggregatorAccountDto) {
    await this.own(branchId, id);
    try {
      return await this.prisma.aggregatorAccount.update({
        where: { id },
        data: dto,
      });
    } catch (e) {
      throw this.duplicate(e, dto.name);
    }
  }

  private duplicate(e: unknown, name: string) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return new ConflictException(`"${name}" is already added`);
    return e;
  }

  /** An app with orders is kept for the reports: it is switched off instead. */
  async remove(branchId: string, id: string) {
    await this.own(branchId, id);
    const orders = await this.prisma.order.count({
      where: { aggregatorAccountId: id },
    });
    if (orders) {
      await this.prisma.aggregatorAccount.update({
        where: { id },
        data: { isActive: false },
      });
      return { deleted: false, switchedOff: true };
    }
    await this.prisma.aggregatorAccount.delete({ where: { id } });
    return { deleted: true, switchedOff: false };
  }

  /** Save prices / on-off for many items at once (rows equal to the default are dropped). */
  async savePrices(branchId: string, id: string, dto: AggregatorPricesDto) {
    await this.own(branchId, id);
    const ids = [...new Set(dto.items.map((i) => i.menuItemId))];
    const found = await this.prisma.menuItem.count({
      where: { id: { in: ids }, branchId },
    });
    if (found !== ids.length)
      throw new BadRequestException('Some items are not on this branch menu');
    await this.prisma.$transaction(async (tx) => {
      for (const i of dto.items) {
        const where = {
          aggregatorAccountId_menuItemId: {
            aggregatorAccountId: id,
            menuItemId: i.menuItemId,
          },
        };
        if (i.price === null && i.isAvailable) {
          await tx.aggregatorItemPrice.deleteMany({
            where: { aggregatorAccountId: id, menuItemId: i.menuItemId },
          });
          continue;
        }
        const data = { price: i.price, isAvailable: i.isAvailable };
        await tx.aggregatorItemPrice.upsert({
          where,
          update: data,
          create: {
            ...data,
            aggregatorAccountId: id,
            menuItemId: i.menuItemId,
          },
        });
      }
    });
    return { saved: dto.items.length };
  }

  // ------------------------------------------------------- Reconciliation

  /** Paid app orders in the range, each with its split and adjustments. */
  async orders(branchId: string, from: string, to: string, accountId?: string) {
    assertRange(from, to);
    const day = await this.time.dayForBranch(branchId);
    const rows = await this.prisma.order.findMany({
      where: {
        branchId,
        status: 'PAID',
        billedAt: day.range(from, to),
        aggregatorAccountId: accountId ? accountId : { not: null },
      },
      orderBy: { billedAt: 'asc' },
      select: {
        id: true,
        orderNumber: true,
        billedAt: true,
        aggregatorAccountId: true,
        aggregatorRef: true,
        totalAmount: true,
        tipAmount: true,
        taxAmount: true,
        aggCommission: true,
        aggCommissionTax: true,
        aggFee: true,
        aggTaxRetained: true,
        aggExpectedPayout: true,
        aggAdjustments: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            amount: true,
            reason: true,
            note: true,
            createdByName: true,
            createdAt: true,
          },
        },
      },
    });
    return rows.map((o) => {
      const adjustments = o.aggAdjustments.map((a) => ({
        ...a,
        amount: n(a.amount),
      }));
      const adj = round2(adjustments.reduce((s, a) => s + a.amount, 0));
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        date: day.dateOf(o.billedAt!),
        billedAt: o.billedAt,
        aggregatorAccountId: o.aggregatorAccountId!,
        aggregatorRef: o.aggregatorRef,
        invoice: round2(n(o.totalAmount) - n(o.tipAmount)),
        taxRetained: n(o.aggTaxRetained),
        commission: n(o.aggCommission),
        commissionTax: n(o.aggCommissionTax),
        fee: n(o.aggFee),
        expectedPayout: n(o.aggExpectedPayout),
        adjustments,
        adjustmentTotal: adj,
        netPayout: round2(n(o.aggExpectedPayout) + adj),
      };
    });
  }

  /**
   * Per app for the range: orders, invoice value, what the app keeps, the
   * expected payout, adjustments, what was actually received (payouts whose
   * period ends in the range) and the difference still open.
   */
  async summary(branchId: string, from: string, to: string) {
    const [apps, orders, extra, payouts] = await Promise.all([
      this.prisma.aggregatorAccount.findMany({
        where: { branchId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, name: true, color: true, isActive: true },
      }),
      this.orders(branchId, from, to),
      // Adjustments not tied to an order (a penalty, a bonus) count by date.
      this.prisma.aggregatorAdjustment.findMany({
        where: {
          orderId: null,
          aggregatorAccount: { branchId },
          date: { gte: asDate(from), lte: asDate(to) },
        },
        orderBy: { date: 'asc' },
      }),
      this.prisma.aggregatorPayout.findMany({
        where: {
          aggregatorAccount: { branchId },
          toDate: { gte: asDate(from), lte: asDate(to) },
        },
        orderBy: { receivedOn: 'asc' },
      }),
    ]);
    const sum = <T>(xs: T[], f: (x: T) => number) =>
      round2(xs.reduce((s, x) => s + f(x), 0));
    return {
      from,
      to,
      apps: apps.map((a) => {
        const os = orders.filter((o) => o.aggregatorAccountId === a.id);
        const loose = extra.filter((x) => x.aggregatorAccountId === a.id);
        const paid = payouts.filter((p) => p.aggregatorAccountId === a.id);
        const expected = sum(os, (o) => o.expectedPayout);
        const adjustments = round2(
          sum(os, (o) => o.adjustmentTotal) + sum(loose, (x) => n(x.amount)),
        );
        const received = sum(paid, (p) => n(p.amount));
        return {
          ...a,
          orders: os.length,
          invoice: sum(os, (o) => o.invoice),
          taxRetained: sum(os, (o) => o.taxRetained),
          commission: sum(os, (o) => o.commission),
          commissionTax: sum(os, (o) => o.commissionTax),
          fees: sum(os, (o) => o.fee),
          expectedPayout: expected,
          adjustments,
          netExpected: round2(expected + adjustments),
          received,
          /** Positive = the app still owes the restaurant. */
          pending: round2(expected + adjustments - received),
          otherAdjustments: loose.map((x) => ({
            id: x.id,
            amount: n(x.amount),
            reason: x.reason,
            note: x.note,
            date: ymd(x.date),
            createdByName: x.createdByName,
          })),
          payouts: paid.map((p) => ({
            id: p.id,
            fromDate: ymd(p.fromDate),
            toDate: ymd(p.toDate),
            receivedOn: ymd(p.receivedOn),
            amount: n(p.amount),
            reference: p.reference,
            note: p.note,
            createdByName: p.createdByName,
          })),
        };
      }),
    };
  }

  async addAdjustment(
    branchId: string,
    user: { id: string; name: string },
    dto: AggregatorAdjustmentDto,
  ) {
    await this.own(branchId, dto.aggregatorAccountId);
    let date = dto.date;
    if (dto.orderId) {
      const o = await this.prisma.order.findFirst({
        where: {
          id: dto.orderId,
          branchId,
          aggregatorAccountId: dto.aggregatorAccountId,
        },
        select: { billedAt: true, createdAt: true },
      });
      if (!o) throw new BadRequestException('Not an order of this app');
      const day = await this.time.dayForBranch(branchId);
      date = day.dateOf(o.billedAt ?? o.createdAt);
    }
    if (!date) throw new BadRequestException('Pick the date');
    return this.prisma.aggregatorAdjustment.create({
      data: {
        aggregatorAccountId: dto.aggregatorAccountId,
        orderId: dto.orderId ?? null,
        amount: dto.amount,
        reason: dto.reason,
        note: dto.note || null,
        date: asDate(date),
        createdById: user.id,
        createdByName: user.name,
      },
    });
  }

  async removeAdjustment(branchId: string, id: string) {
    const { count } = await this.prisma.aggregatorAdjustment.deleteMany({
      where: { id, aggregatorAccount: { branchId } },
    });
    if (!count) throw new NotFoundException('Adjustment not found');
    return { ok: true };
  }

  async addPayout(
    branchId: string,
    user: { id: string; name: string },
    dto: AggregatorPayoutDto,
  ) {
    await this.own(branchId, dto.aggregatorAccountId);
    return this.prisma.aggregatorPayout.create({
      data: {
        aggregatorAccountId: dto.aggregatorAccountId,
        fromDate: asDate(dto.fromDate),
        toDate: asDate(dto.toDate),
        receivedOn: asDate(dto.receivedOn),
        amount: dto.amount,
        reference: dto.reference || null,
        note: dto.note || null,
        createdById: user.id,
        createdByName: user.name,
      },
    });
  }

  async removePayout(branchId: string, id: string) {
    const { count } = await this.prisma.aggregatorPayout.deleteMany({
      where: { id, aggregatorAccount: { branchId } },
    });
    if (!count) throw new NotFoundException('Payout not found');
    return { ok: true };
  }
}
