import { BadRequestException, Injectable } from '@nestjs/common';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { addDaysToDate } from '../../common/time';
import { PrismaService } from '../../prisma/prisma.service';
import {
  dailySeries,
  hourlySeries,
  parsePeriod,
  PERIOD_PRESETS,
  type PeriodPreset,
  presetRange,
} from './sales-overview';

const round2 = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: BranchTimeService,
  ) {}

  async getSummary(branchId: string) {
    // "Today" is the branch's business day: after a late night it is still
    // yesterday's until the day end set in Settings.
    const day = await this.time.dayForBranch(branchId);
    const startOfDay = day.range(day.today(), day.today()).gte;

    const [
      revenueAgg,
      ordersToday,
      orderTypeCounts,
      tableCounts,
      kitchenQueue,
      recentOrders,
    ] = await Promise.all([
      this.prisma.order.aggregate({
        where: { branchId, status: 'PAID', billedAt: { gte: startOfDay } },
        _sum: { totalAmount: true },
      }),
      this.prisma.order.count({
        where: { branchId, createdAt: { gte: startOfDay } },
      }),
      this.prisma.order.groupBy({
        by: ['channel'],
        where: { branchId, createdAt: { gte: startOfDay } },
        _count: true,
      }),
      this.prisma.table.groupBy({
        by: ['status'],
        where: { floor: { branchId } },
        _count: true,
      }),
      this.prisma.kot.groupBy({
        by: ['status'],
        where: {
          order: { branchId },
          status: { notIn: ['SERVED', 'CANCELLED'] },
        },
        _count: true,
      }),
      this.prisma.order.findMany({
        where: { branchId, status: 'PAID' },
        orderBy: { billedAt: 'desc' },
        take: 6,
        select: {
          id: true,
          orderNumber: true,
          type: true,
          totalAmount: true,
          billedAt: true,
        },
      }),
    ]);

    const tableStatusMap = Object.fromEntries(
      tableCounts.map((row) => [row.status, row._count]),
    );
    const kitchenQueueMap = Object.fromEntries(
      kitchenQueue.map((row) => [row.status, row._count]),
    );
    // Online = placed by a guest through the website or QR (Order.channel),
    // everything else was rung up by staff.
    const channels = orderTypeCounts.reduce(
      (acc, row) => {
        if (row.channel === 'ONLINE') {
          acc.online += row._count;
        } else {
          acc.offline += row._count;
        }
        return acc;
      },
      { online: 0, offline: 0 },
    );

    return {
      todayRevenue: Number(revenueAgg._sum.totalAmount ?? 0),
      todayOrders: ordersToday,
      channels,
      tables: {
        available: tableStatusMap.AVAILABLE ?? 0,
        occupied: tableStatusMap.OCCUPIED ?? 0,
        reserved: tableStatusMap.RESERVED ?? 0,
        cleaning: tableStatusMap.CLEANING ?? 0,
        outOfService: tableStatusMap.OUT_OF_SERVICE ?? 0,
      },
      kitchenQueue: {
        new: kitchenQueueMap.NEW ?? 0,
        accepted: kitchenQueueMap.ACCEPTED ?? 0,
        preparing: kitchenQueueMap.PREPARING ?? 0,
        ready: kitchenQueueMap.READY ?? 0,
      },
      recentOrders,
    };
  }

  async getTrends(branchId: string, days = 14) {
    const day = await this.time.dayForBranch(branchId);
    const today = day.today();
    const first = addDaysToDate(today, -(days - 1));
    const since = day.range(first, first).gte;

    const [orders, wasteLogs] = await Promise.all([
      this.prisma.order.findMany({
        where: { branchId, status: 'PAID', billedAt: { gte: since } },
        select: { totalAmount: true, billedAt: true },
      }),
      this.prisma.wasteLog.findMany({
        where: { branchId, createdAt: { gte: since } },
        select: { quantity: true, unitCostAtWaste: true, createdAt: true },
      }),
    ]);

    // Business-day keys (restaurant timezone + shift timings).
    const dateKey = (d: Date) => day.dateOf(d);
    const revenueByDay = new Map<string, number>();
    const wasteByDay = new Map<string, number>();
    for (let i = 0; i < days; i++) {
      const key = addDaysToDate(first, i);
      revenueByDay.set(key, 0);
      wasteByDay.set(key, 0);
    }

    for (const order of orders) {
      if (!order.billedAt) continue;
      const key = dateKey(order.billedAt);
      if (revenueByDay.has(key)) {
        revenueByDay.set(
          key,
          revenueByDay.get(key)! + Number(order.totalAmount),
        );
      }
    }

    for (const log of wasteLogs) {
      const key = dateKey(log.createdAt);
      if (wasteByDay.has(key)) {
        const cost = Number(log.quantity) * Number(log.unitCostAtWaste);
        wasteByDay.set(key, wasteByDay.get(key)! + cost);
      }
    }

    return {
      revenue: [...revenueByDay.entries()].map(([date, amount]) => ({
        date,
        amount: Math.round(amount * 100) / 100,
      })),
      waste: [...wasteByDay.entries()].map(([date, cost]) => ({
        date,
        cost: Math.round(cost * 100) / 100,
      })),
    };
  }

  /**
   * All the money for a period: total sales, every payment method, bills
   * still due, refunds, sales by order type, and a chart series — hourly
   * for a single day (like the Sales by hour report), daily otherwise.
   */
  async getSales(
    branchId: string,
    from?: string,
    to?: string,
    preset?: string,
  ) {
    const day = await this.time.dayForBranch(branchId);
    if (preset && !PERIOD_PRESETS.includes(preset as PeriodPreset))
      throw new BadRequestException(`Unknown period "${preset}"`);
    const period = preset
      ? presetRange(preset as PeriodPreset, day.today())
      : parsePeriod(from, to, day.today());
    if (typeof period === 'string') throw new BadRequestException(period);
    const range = day.range(period.from, period.to);

    const [paid, payments, due, refunds, cancelled] = await Promise.all([
      this.prisma.order.findMany({
        where: { branchId, status: 'PAID', billedAt: range },
        select: {
          totalAmount: true,
          type: true,
          createdAt: true,
          billedAt: true,
        },
      }),
      this.prisma.payment.groupBy({
        by: ['method'],
        where: { order: { branchId, status: 'PAID', billedAt: range } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      // Bills handed over but not fully paid yet (part payments included).
      this.prisma.order.findMany({
        where: { branchId, status: 'BILLED', billedAt: range },
        select: { totalAmount: true, payments: { select: { amount: true } } },
      }),
      this.prisma.refund.aggregate({
        where: { createdAt: range, order: { branchId } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.order.count({
        where: { branchId, status: 'CANCELLED', createdAt: range },
      }),
    ]);

    const total = paid.reduce((s, o) => s + Number(o.totalAmount), 0);
    const byType = new Map<string, { amount: number; orders: number }>();
    for (const o of paid) {
      const r = byType.get(o.type) ?? { amount: 0, orders: 0 };
      r.amount += Number(o.totalAmount);
      r.orders++;
      byType.set(o.type, r);
    }
    const dueAmount = due.reduce(
      (s, o) =>
        s +
        Math.max(
          0,
          Number(o.totalAmount) -
            o.payments.reduce((p, x) => p + Number(x.amount), 0),
        ),
      0,
    );
    const single = period.from === period.to;
    const startHour = Math.floor(
      (Number(day.rules.dayEndTime.slice(0, 2)) || 0) % 24,
    );

    return {
      from: period.from,
      to: period.to,
      totalSales: round2(total),
      orders: paid.length,
      avgOrder: paid.length ? round2(total / paid.length) : 0,
      cancelledOrders: cancelled,
      payments: payments
        .map((p) => ({
          method: p.method,
          count: p._count._all,
          amount: round2(Number(p._sum.amount ?? 0)),
        }))
        .sort((a, b) => b.amount - a.amount),
      due: { amount: round2(dueAmount), orders: due.length },
      refunds: {
        amount: round2(Number(refunds._sum.amount ?? 0)),
        count: refunds._count._all,
      },
      byType: [...byType.entries()]
        .map(([type, r]) => ({
          type,
          amount: round2(r.amount),
          orders: r.orders,
        }))
        .sort((a, b) => b.amount - a.amount),
      granularity: single ? ('hour' as const) : ('day' as const),
      series: single
        ? hourlySeries(
            paid.map((o) => ({
              createdAt: o.createdAt,
              amount: Number(o.totalAmount),
            })),
            day.tz,
            startHour,
          )
        : dailySeries(
            paid.map((o) => ({
              day: day.dateOf(o.billedAt!),
              amount: Number(o.totalAmount),
            })),
            period.from,
            period.to,
          ),
    };
  }
}
