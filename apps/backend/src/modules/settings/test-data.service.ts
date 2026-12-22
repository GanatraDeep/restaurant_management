import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

export interface ClearTestDataOptions {
  /** Also delete the branch's customers (and their gift cards). */
  customers: boolean;
  /** Also delete the branch's menu: categories, items, add-on groups. */
  menu: boolean;
  /** The branch's name, typed by the owner to confirm. */
  confirm: string;
}

/** Same text, ignoring case and extra spaces. */
export function sameName(a: string, b: string) {
  const n = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  return n(a) === n(b);
}

/**
 * Owner-only "start fresh" for one branch, after testing and before going
 * live: removes the test bills (and everything hanging off them), and
 * optionally the test customers and menu. Kitchen stations, tables, staff,
 * settings, printers, stock and the Dish Library are kept.
 */
@Injectable()
export class TestDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async counts(branchId: string) {
    const [orders, customers, items, categories, addOns, reservations, fiscal] =
      await Promise.all([
        this.prisma.order.count({ where: { branchId } }),
        this.prisma.customer.count({ where: { branchId } }),
        this.prisma.menuItem.count({ where: { branchId } }),
        this.prisma.menuCategory.count({ where: { branchId } }),
        this.prisma.modifierGroup.count({ where: { branchId } }),
        this.prisma.reservation.count({ where: { branchId } }),
        this.prisma.verifactuRecord.count({ where: { branchId } }),
      ]);
    return {
      orders,
      customers,
      items,
      categories,
      addOns,
      reservations,
      // Registered tax records can't be deleted (Spain's VERI*FACTU).
      blocked:
        fiscal > 0
          ? 'This branch has registered VERI*FACTU invoices, which by law cannot be deleted.'
          : null,
    };
  }

  async clear(userId: string, branchId: string, opts: ClearTestDataOptions) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { name: true },
    });
    if (!branch) throw new BadRequestException('Branch not found');
    if (!sameName(opts.confirm ?? '', branch.name))
      throw new BadRequestException(
        `Type the branch name "${branch.name}" to confirm`,
      );
    const before = await this.counts(branchId);
    if (before.blocked) throw new BadRequestException(before.blocked);

    await this.prisma.$transaction(
      async (tx) => {
        const orderIds = (
          await tx.order.findMany({ where: { branchId }, select: { id: true } })
        ).map((o) => o.id);
        // Marketplace orders and loyalty points that came from the test bills.
        await tx.aggregatorOrder.deleteMany({
          where: { orderId: { in: orderIds } },
        });
        await tx.loyaltyTransaction.deleteMany({
          where: { branchId, orderId: { in: orderIds } },
        });
        // Items, KOTs, payments, refunds, gift-card use and print requests go with them.
        await tx.order.deleteMany({ where: { branchId } });
        await tx.tableRequest.deleteMany({ where: { branchId } });
        await tx.cashClosing.deleteMany({ where: { branchId } });
        await tx.reservation.deleteMany({ where: { branchId } });
        await tx.waitlistEntry.deleteMany({ where: { branchId } });
        const floors = await tx.floor.findMany({
          where: { branchId },
          select: { id: true },
        });
        await tx.table.updateMany({
          where: { floorId: { in: floors.map((f) => f.id) } },
          data: { status: 'AVAILABLE' },
        });

        if (opts.customers) {
          await tx.giftCard.deleteMany({ where: { branchId } });
          await tx.customer.updateMany({
            where: { branchId },
            data: { referredById: null },
          });
          await tx.customer.deleteMany({ where: { branchId } });
        } else {
          // Kept customers: their visits, spend and points came from the test bills.
          await tx.loyaltyTransaction.deleteMany({ where: { branchId } });
          await tx.customer.updateMany({
            where: { branchId },
            data: {
              loyaltyPoints: 0,
              lifetimeSpend: 0,
              visitCount: 0,
              lastVisitAt: null,
            },
          });
        }

        if (opts.menu) {
          const items = await tx.menuItem.findMany({
            where: { branchId },
            select: { id: true },
          });
          await tx.comboComponent.deleteMany({
            where: { componentItemId: { in: items.map((i) => i.id) } },
          });
          await tx.menuItem.deleteMany({ where: { branchId } });
          await tx.menuCategory.deleteMany({ where: { branchId } });
          await tx.modifierGroup.deleteMany({ where: { branchId } });
        }
      },
      { timeout: 120_000 },
    );

    const removed = {
      orders: before.orders,
      reservations: before.reservations,
      customers: opts.customers ? before.customers : 0,
      items: opts.menu ? before.items : 0,
      categories: opts.menu ? before.categories : 0,
      addOns: opts.menu ? before.addOns : 0,
    };
    await this.audit.record({
      userId,
      action: 'branch.test_data_cleared',
      entity: 'Branch',
      entityId: branchId,
      metadata: removed,
    });
    return { removed };
  }
}
