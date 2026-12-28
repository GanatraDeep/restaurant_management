import { WalletService } from '../billing/wallet.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, type AggregatorProvider } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  canTransitionKot,
  KOT_STARTED_STATUSES,
  type BillApprovalDto,
  type BillPreviewDto,
  type CartItemDto,
  type CheckoutDto,
  type EditPaymentsDto,
  type CreateOrderDto,
  type RefundDto,
  type SessionUser,
  type UpdateOrderDto,
  type UpdateOrderItemDto,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { GiftCardsService } from '../gift-cards/gift-cards.service';
import { InventoryService } from '../inventory/inventory.service';
import { MarketingService } from '../marketing/marketing.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { resolveProfile } from './escpos/encoder';
import { PrismaService } from '../../prisma/prisma.service';
import { rulesFromBranch } from '../../common/services/branch-time.service';
import { businessDate } from '../../common/time';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import {
  computeOrderTotals,
  priceLine,
  round2,
  toEffectiveInclusiveUnitPrice,
} from './pricing';
import {
  computeBill,
  discountPercentOf,
  manualDiscountEntry,
  settlePayments,
  type Bill,
  withRestAsDiscount,
} from './settlement';
import {
  appliesTakeawayCharge,
  computeTakeawayCharge,
} from './takeaway-charge';
import type { TaxMode } from '@nodedr-restaurant/types';
import { VerifactuService } from '../verifactu/verifactu.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import type { KitchenCorrection } from './kot-print.service';
import { earnKind } from '../loyalty/loyalty-rules';
import { BillControlsService, type Approver } from './bill-controls.service';
import { itemVariants } from '../menu/menu-variants';
import { finishKitchenTickets } from '../kds/finish-kitchen';
import {
  appSplitFields,
  withAppPrice,
  type PricedItem,
} from '../manual-aggregators/split';
import {
  AggregatorStatusService,
  KOT_TO_AGGREGATOR_STATUS,
} from '../aggregators/aggregator-status.service';

const KOT_FORWARD_STATUSES = [
  'ACCEPTED',
  'PREPARING',
  'READY',
  'SERVED',
] as const;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly giftCards: GiftCardsService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly marketing: MarketingService,
    private readonly webhooks: WebhooksService,
    private readonly verifactu: VerifactuService,
    private readonly aggregatorStatus: AggregatorStatusService,
    // Optional: absent in unit tests that build the service by hand.
    @Optional() private readonly wallet?: WalletService,
    @Optional() loyaltyService?: LoyaltyService,
    @Optional() billControls?: BillControlsService,
  ) {
    this.loyalty = loyaltyService ?? new LoyaltyService(prisma);
    this.controls =
      billControls ?? new BillControlsService(prisma, notifications);
  }

  private readonly loyalty: LoyaltyService;
  private readonly controls: BillControlsService;

  /**
   * The restaurant's bill controls for taking a dish off (or lowering it):
   * a reason if asked for, and approval once it went to the kitchen / was
   * printed on a bill. No actor (a system path) = nothing to check.
   */
  private async itemControl(
    branchId: string,
    order: { billPrintedAt: Date | null },
    item: { id: string; nameSnapshot: string; counterPrintedAt: Date | null },
    actor: SessionUser | undefined,
    reason: string | undefined,
    approval: BillApprovalDto | undefined,
  ): Promise<{ approver: Approver | null; afterKot: boolean }> {
    if (!actor) return { approver: null, afterKot: false };
    const controls = await this.controls.forBranch(branchId);
    const afterKot =
      !!order.billPrintedAt ||
      !!item.counterPrintedAt ||
      (await this.prisma.kotItem.count({
        where: { orderItemId: item.id, kot: { status: { not: 'CANCELLED' } } },
      })) > 0;
    this.controls.requireReason(controls, actor, reason);
    const approver = await this.controls.authorize(
      actor,
      controls.protectAfterKot && afterKot
        ? [`${item.nameSnapshot} was already sent to the kitchen or printed`]
        : [],
      approval,
    );
    return { approver, afterKot };
  }

  async listOpen(branchId: string, tableId?: string) {
    return this.prisma.order.findMany({
      where: { branchId, status: 'OPEN', ...(tableId ? { tableId } : {}) },
      include: {
        table: true,
        // Options too, so the POS can show what the table has ordered so far
        // (and "+" can order one more of exactly the same line).
        items: {
          include: {
            modifiers: {
              select: {
                modifierId: true,
                nameSnapshot: true,
                priceAdjSnapshot: true,
              },
            },
          },
        },
        customer: true,
        // Paid lines, so the POS knows which saved orders can still be cancelled.
        payments: {
          select: { id: true, method: true, amount: true, createdAt: true },
        },
        aggregatorAccount: { select: { id: true, name: true, color: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOrder(branchId: string, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, branchId },
      include: {
        table: true,
        customer: true,
        items: { include: { modifiers: true, menuItem: true } },
        kots: { include: { items: true, station: true } },
        payments: true,
        aggregatorAccount: { select: { id: true, name: true, color: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async printerProfile(branchId: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        printerPaperWidthMm: true,
        printerCodepage: true,
        printerColumns: true,
      },
    });
    return resolveProfile({
      paperWidthMm: branch?.printerPaperWidthMm,
      codepage: branch?.printerCodepage,
      columns: branch?.printerColumns,
    });
  }

  async getReceiptData(branchId: string, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, branchId },
      include: {
        table: true,
        customer: true,
        items: { include: { modifiers: true } },
        payments: true,
        createdBy: { select: { name: true } },
        branch: { include: { restaurant: true } },
        aggregatorAccount: {
          select: { name: true, hideBillPrices: true, gstByAggregator: true },
        },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  // Customer-facing channels (website / QR / integration) must never accept
  // an item from a category the owner switched off under "Show on website" —
  // hiding it from the menu listing alone would still let someone order it
  // with a known item id.
  private async assertOrderableOnWebsite(
    branchId: string,
    menuItemIds: string[],
  ) {
    const hidden = await this.prisma.menuItem.findMany({
      where: {
        id: { in: menuItemIds },
        branchId,
        category: { showOnWebsite: false },
      },
      select: { name: true },
    });
    if (hidden.length > 0) {
      throw new BadRequestException(
        `${hidden.map((h) => `"${h.name}"`).join(', ')} is not available for online ordering`,
      );
    }
  }

  private assertAvailable(items: { name: string; isActive: boolean }[]) {
    const off = items.filter((m) => !m.isActive);
    if (off.length > 0) {
      throw new BadRequestException(
        `${off.map((m) => `"${m.name}"`).join(', ')} ${off.length === 1 ? 'is' : 'are'} switched off on the menu right now`,
      );
    }
  }

  private async getBranchTaxMode(branchId: string): Promise<TaxMode> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { taxMode: true },
    });
    // Falls back to INCLUSIVE (the schema default, and the only mode that
    // existed before multi-region tax) if the branch somehow can't be
    // found here — createOrder/addItems already 404 earlier when the
    // branch itself is invalid, so this is just belt-and-suspenders.
    return branch?.taxMode ?? 'INCLUSIVE';
  }

  /** Same number as the QR flow stores: digits only, no +91 / leading 0. */
  private normalPhone(phone: string) {
    return phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  }

  async lookupCustomer(branchId: string, phone: string) {
    const p = this.normalPhone(phone);
    if (p.length < 6) return null;
    const c = await this.prisma.customer.findFirst({
      where: { branchId, phone: p },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        address: true,
        _count: { select: { orders: true } },
      },
    });
    return c
      ? { id: c.id, name: c.name, address: c.address, orders: c._count.orders }
      : null;
  }

  private async findOrAddCustomer(
    branchId: string,
    input: { phone: string; name?: string; address?: string },
  ) {
    const phone = this.normalPhone(input.phone);
    const name = input.name?.trim() || undefined;
    const address = input.address?.trim() || undefined;
    const existing = await this.prisma.customer.findFirst({
      where: { branchId, phone },
      orderBy: { createdAt: 'asc' },
    });
    if (!existing) {
      const created = await this.prisma.customer.create({
        data: { branchId, phone, name, address },
      });
      await this.loyalty.onJoined(created.id);
      return created;
    }
    // Fill in what the record is missing; never overwrite what's on file.
    const fill = {
      ...(!existing.name && name ? { name } : {}),
      ...(!existing.address && address ? { address } : {}),
    };
    return Object.keys(fill).length
      ? this.prisma.customer.update({ where: { id: existing.id }, data: fill })
      : existing;
  }

  async createOrder(
    branchId: string,
    userId: string,
    dto: CreateOrderDto,
    options: {
      channel?: 'STAFF' | 'ONLINE';
      requireAcceptance?: boolean;
      // Table-QR "pay first": waits for staff (who check the UPI payment)
      // whatever the auto-confirm setting says.
      payFirst?: boolean;
      clientRequestId?: string;
      // Zomato / Swiggy order (see modules/aggregators). The marketplace
      // lists its own menu, so the website-visibility check is skipped.
      aggregator?: AggregatorProvider;
      // Placed on the storefront website, with the points / reward / coupon
      // the customer chose (checkout starts from them).
      storefront?: {
        loyaltyPointsRequested?: number;
        loyaltyRewardId?: string | null;
        couponCode?: string | null;
      };
    } = {},
  ) {
    const channel = options.channel ?? 'STAFF';
    // Online orders wait for a staff member to accept them unless this
    // branch is set to auto-confirm (Settings > Online orders).
    let acceptance: 'NOT_REQUIRED' | 'PENDING' | 'ACCEPTED' = 'NOT_REQUIRED';
    if (options.requireAcceptance) {
      const branch = await this.prisma.branch.findUnique({
        where: { id: branchId },
        select: { autoConfirmOrders: true },
      });
      acceptance = branch?.autoConfirmOrders ? 'ACCEPTED' : 'PENDING';
    }
    if (options.payFirst) acceptance = 'PENDING';
    // Accepted on arrival (auto-confirm): the kitchen shouldn't have to tap
    // Accept again, so its tickets start out accepted.
    const autoAccepted = acceptance === 'ACCEPTED';
    const menuItemIds = [...new Set(dto.items.map((i) => i.menuItemId))];
    if (channel === 'ONLINE' && !options.aggregator)
      await this.assertOrderableOnWebsite(branchId, menuItemIds);
    const menuItems = await this.prisma.menuItem.findMany({
      where: { id: { in: menuItemIds }, branchId },
    });
    if (menuItems.length !== menuItemIds.length) {
      throw new BadRequestException(
        'One or more menu items are invalid for this branch',
      );
    }
    // Switched off on the Menu page (sold out, seasonal). A marketplace order
    // was already taken by Zomato/Swiggy, so it isn't refused here.
    if (!options.aggregator) this.assertAvailable(menuItems);
    // A food-app order punched in by hand: sold at the app's prices.
    const app = dto.aggregatorAccountId
      ? await this.appPricing(branchId, dto.aggregatorAccountId, menuItems)
      : null;
    if (app) dto = { ...dto, type: 'TAKEAWAY', tableId: undefined };
    const menuItemById = new Map(
      (app?.items ?? menuItems).map((m) => [m.id, m]),
    );
    const taxMode = await this.getBranchTaxMode(branchId);

    const modifierIds = [...new Set(dto.items.flatMap((i) => i.modifierIds))];
    const modifiers = await this.prisma.modifier.findMany({
      where: { id: { in: modifierIds } },
    });
    const modifierById = new Map(modifiers.map((m) => [m.id, m]));
    if (modifiers.length !== modifierIds.length) {
      throw new BadRequestException('One or more modifiers are invalid');
    }
    await this.validateModifierSelections(
      branchId,
      dto.items,
      channel === 'ONLINE',
    );

    // A client-supplied tableId/customerId that belongs to a different
    // branch/restaurant must never be trusted directly: without this check,
    // the order below would create a real FK link to another tenant's
    // table (and flip its status to OCCUPIED) or customer, and this
    // branch's own staff could then read that other tenant's table/customer
    // details back out via getOrder()/getReceiptData()'s `include`.
    if (dto.tableId) {
      const table = await this.prisma.table.findFirst({
        where: { id: dto.tableId, floor: { branchId } },
        select: { id: true },
      });
      if (!table) {
        throw new BadRequestException('Table is invalid for this branch');
      }
    }
    // The guest's number (and name) typed in at the POS: their customer
    // record is found by number, or added, and linked to the order.
    if (dto.customer && !dto.customerId && channel === 'STAFF') {
      const c = await this.findOrAddCustomer(branchId, dto.customer);
      dto = {
        ...dto,
        customerId: c.id,
        guestName: dto.guestName ?? c.name ?? undefined,
      };
    }
    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, branchId },
        select: { id: true },
      });
      if (!customer) {
        throw new BadRequestException('Customer is invalid for this branch');
      }
    }

    const lineInputs = dto.items.map((cartItem) =>
      this.buildLine(
        cartItem,
        menuItemById,
        modifierById,
        taxMode,
        channel !== 'ONLINE',
      ),
    );
    const totals = computeOrderTotals(lineInputs.map((l) => l.priced));

    // Delivery: the pincode must fall in one of this branch's active zones
    // and the item total must clear the zone's minimum. The zone's fee/ETA
    // are snapshotted onto the order.
    let delivery: Pick<
      Prisma.OrderUncheckedCreateInput,
      | 'deliveryZoneId'
      | 'deliveryFee'
      | 'deliveryAddress'
      | 'deliveryPincode'
      | 'deliveryPhone'
      | 'deliveryStatus'
      | 'deliveryEtaAt'
    > | null = null;
    if (dto.type === 'DELIVERY') {
      // Zone rules only apply once a branch has defined zones. Until then
      // delivery orders behave as before (no fee, address may travel in the
      // notes), so existing website integrations keep working.
      const hasZones =
        (await this.prisma.deliveryZone.count({
          where: { branchId, isActive: true },
        })) > 0;
      if (hasZones && !dto.delivery) {
        throw new BadRequestException(
          'Delivery orders need an address, pincode and phone',
        );
      }
      delivery = {
        deliveryStatus: 'UNASSIGNED',
        deliveryAddress: dto.delivery?.address,
        deliveryPincode: dto.delivery?.pincode,
        deliveryPhone: dto.delivery?.phone,
      };
      if (hasZones && dto.delivery) {
        const zone = await this.prisma.deliveryZone.findFirst({
          where: {
            branchId,
            isActive: true,
            pincodes: { has: dto.delivery.pincode },
          },
        });
        if (!zone) {
          throw new BadRequestException(
            'Sorry, we do not deliver to that pincode',
          );
        }
        if (totals.subtotal < Number(zone.minOrderAmount)) {
          throw new BadRequestException(
            `Minimum order for ${zone.name} is ₹${Number(zone.minOrderAmount)}`,
          );
        }
        delivery.deliveryZoneId = zone.id;
        delivery.deliveryFee = zone.fee;
        delivery.deliveryEtaAt = new Date(
          Date.now() + zone.etaMinutes * 60_000,
        );
      }
    }
    let scheduledFor: Date | undefined;
    if (dto.scheduledFor) {
      scheduledFor = new Date(dto.scheduledFor);
      if (scheduledFor.getTime() < Date.now() + 10 * 60_000) {
        throw new BadRequestException(
          'Scheduled time must be at least 10 minutes from now',
        );
      }
    }

    const orderNumber = await this.nextOrderNumber(branchId);

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          branchId,
          orderNumber,
          type: dto.type,
          channel,
          acceptance,
          tableId: dto.tableId,
          guestCount: dto.guestCount,
          customerId: dto.customerId,
          guestName: dto.guestName,
          notes: dto.notes,
          clientRequestId: options.clientRequestId,
          aggregator: options.aggregator,
          aggregatorAccountId: app?.account.id,
          aggregatorRef: app ? dto.aggregatorRef || null : undefined,
          payFirst: options.payFirst ?? false,
          ...(options.storefront
            ? {
                fromStorefront: true,
                loyaltyPointsRequested:
                  options.storefront.loyaltyPointsRequested ?? 0,
                loyaltyRewardId: options.storefront.loyaltyRewardId ?? null,
                couponCode: options.storefront.couponCode ?? null,
              }
            : {}),
          createdById: userId,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: 0,
          totalAmount: totals.subtotal,
          scheduledFor,
          ...(delivery
            ? {
                deliveryZoneId: delivery.deliveryZoneId,
                deliveryFee: delivery.deliveryFee,
                deliveryAddress: delivery.deliveryAddress,
                deliveryPincode: delivery.deliveryPincode,
                deliveryPhone: delivery.deliveryPhone,
                deliveryStatus: delivery.deliveryStatus,
                deliveryEtaAt: delivery.deliveryEtaAt,
              }
            : {}),
          items: {
            create: lineInputs.map((line) => ({
              menuItem: { connect: { id: line.menuItem.id } },
              nameSnapshot: line.menuItem.name,
              unitPriceSnapshot: line.menuItem.price,
              taxRateSnapshot: line.menuItem.taxRatePercent,
              quantity: line.cartItem.quantity,
              lineTotal: line.priced.lineTotal,
              kitchenNote: line.cartItem.kitchenNote,
              modifiers: {
                create: line.selectedModifiers.map((m) => ({
                  modifier: { connect: { id: m.id } },
                  nameSnapshot: m.name,
                  priceAdjSnapshot: m.priceAdjustment,
                })),
              },
            })),
          },
        },
        include: { items: true },
      });

      if (dto.tableId) {
        await tx.table.update({
          where: { id: dto.tableId },
          data: { status: 'OCCUPIED', statusSince: new Date() },
        });
      }

      // A pending online order must not reach the kitchen until accepted
      // (acceptOrder() generates the tickets then).
      // A scheduled order also waits: releaseDueScheduledOrders() sends it to
      // the kitchen shortly before its time.
      if (acceptance !== 'PENDING' && !this.isDeferred(scheduledFor)) {
        await this.generateKots(tx, created.id, branchId, created.items, {
          accepted: autoAccepted,
        });
      }

      return created;
    });

    // `acceptance` rides along so a kitchen screen can sound the alert for an
    // order that is waiting on a yes/no (it has no ticket to announce yet).
    this.realtime.emitToBranch(branchId, 'order.created', {
      id: order.id,
      acceptance,
    });

    const full = await this.getOrder(branchId, order.id);

    // "New order" is targeted by permission, not a hardcoded role — any
    // custom role holding kds.manage (the same key that gates the KDS
    // screens themselves, see packages/types/src/permissions.ts) gets it,
    // so a renamed/custom kitchen role never silently stops receiving
    // orders. Best-effort: a notification failure must never fail order
    // creation, which has already committed by this point — log and move on.
    try {
      const who = full.guestName ?? full.customer?.name ?? undefined;
      if (acceptance === 'PENDING') {
        // Needs a decision: goes to anyone who can accept/cancel orders.
        await this.notifications.notifyByPermission(branchId, 'orders.accept', {
          type: 'order.pending',
          title: options.payFirst
            ? 'New QR order — check the UPI payment, then accept'
            : 'New online order — accept?',
          body: `Order ${full.orderNumber} (${full.type.replace('_', ' ')})${who ? ` — ${who}` : ''} · ₹${Number(full.totalAmount)}`,
          entity: 'Order',
          entityId: full.id,
        });
      } else {
        await this.notifications.notifyByPermission(branchId, 'kds.manage', {
          // Rung up at the POS: the kitchen still hears of it, but it is not
          // an "attention" order (no dot on Orders) — staff entered it.
          type: channel === 'ONLINE' ? 'order.new' : 'order.pos',
          title: channel === 'ONLINE' ? 'New online order' : 'New order',
          body: full.table
            ? `Order ${full.orderNumber} — Table ${full.table.number}`
            : `Order ${full.orderNumber} (${full.type})`,
          entity: 'Order',
          entityId: full.id,
        });
      }
    } catch (err) {
      this.logger.warn(
        `Failed to send new-order notification for order ${full.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    void this.withCustomer(full.id, {
      orderId: full.id,
      orderNumber: full.orderNumber,
      type: full.type,
      channel: full.channel,
      total: Number(full.totalAmount),
      deliveryAddress: full.deliveryAddress,
      deliveryPhone: full.deliveryPhone,
      scheduledFor: full.scheduledFor,
    }).then((data) =>
      this.webhooks.emitForBranch(branchId, 'order.created', data),
    );

    return full;
  }

  async addItems(
    branchId: string,
    orderId: string,
    items: CartItemDto[],
    options: {
      enforceModifierLimits?: boolean;
      websiteOnly?: boolean;
      // New tickets start accepted (an auto-confirmed online round).
      autoAccept?: boolean;
    } = {},
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { items: true, payments: { select: { id: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertNoPayments(order);
    await this.validateModifierSelections(
      branchId,
      items,
      options.enforceModifierLimits ?? false,
    );
    if (order.status !== 'OPEN') {
      throw new BadRequestException('Order is not open — cannot add items');
    }

    const menuItemIds = [...new Set(items.map((i) => i.menuItemId))];
    if (options.websiteOnly)
      await this.assertOrderableOnWebsite(branchId, menuItemIds);
    const menuItems = await this.prisma.menuItem.findMany({
      where: { id: { in: menuItemIds }, branchId },
    });
    if (menuItems.length !== menuItemIds.length) {
      throw new BadRequestException(
        'One or more menu items are invalid for this branch',
      );
    }
    this.assertAvailable(menuItems);
    const app = order.aggregatorAccountId
      ? await this.appPricing(branchId, order.aggregatorAccountId, menuItems)
      : null;
    const menuItemById = new Map(
      (app?.items ?? menuItems).map((m) => [m.id, m]),
    );
    const taxMode = await this.getBranchTaxMode(branchId);

    const modifierIds = [...new Set(items.flatMap((i) => i.modifierIds))];
    const modifiers = await this.prisma.modifier.findMany({
      where: { id: { in: modifierIds } },
    });
    const modifierById = new Map(modifiers.map((m) => [m.id, m]));
    if (modifiers.length !== modifierIds.length) {
      throw new BadRequestException('One or more modifiers are invalid');
    }

    const lineInputs = items.map((cartItem) =>
      this.buildLine(
        cartItem,
        menuItemById,
        modifierById,
        taxMode,
        !options.websiteOnly && !options.enforceModifierLimits,
      ),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const newItems = await Promise.all(
        lineInputs.map((line) =>
          tx.orderItem.create({
            data: {
              orderId,
              menuItemId: line.menuItem.id,
              nameSnapshot: line.menuItem.name,
              unitPriceSnapshot: line.menuItem.price,
              taxRateSnapshot: line.menuItem.taxRatePercent,
              quantity: line.cartItem.quantity,
              lineTotal: line.priced.lineTotal,
              kitchenNote: line.cartItem.kitchenNote,
              modifiers: {
                create: line.selectedModifiers.map((m) => ({
                  modifier: { connect: { id: m.id } },
                  nameSnapshot: m.name,
                  priceAdjSnapshot: m.priceAdjustment,
                })),
              },
            },
          }),
        ),
      );

      const allLines = [...order.items, ...newItems].map((item) =>
        priceLine({
          quantity: item.quantity,
          unitPriceInclusive: Number(item.lineTotal) / item.quantity,
          taxRatePercent: Number(item.taxRateSnapshot),
        }),
      );
      const totals = computeOrderTotals(allLines);

      const result = await tx.order.update({
        where: { id: orderId },
        data: {
          // A printed bill no longer covers everything once more is ordered.
          billPrintedAt: null,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          totalAmount: totals.subtotal,
        },
      });

      // An order still waiting for acceptance gets all its tickets, this round
      // included, when it is accepted (acceptOrder).
      if (order.acceptance !== 'PENDING') {
        await this.generateKots(tx, orderId, branchId, newItems, {
          accepted: options.autoAccept,
        });
      }

      return result;
    });

    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    return this.getOrder(branchId, updated.id);
  }

  // Realistic floor rule: once the kitchen has actually started cooking (or
  // finished) any ticket, the order can no longer be cancelled from the
  // floor — food already in progress must be voided/wasted through
  // inventory instead, not silently disappeared. Cancelling is only safe
  // while every KOT is still NEW/ACCEPTED (queued, not yet fired).
  // Dashboard Orders page. `tab` picks the lifecycle bucket; `channel`/`type`
  // are the Online/Offline and Takeaway/Delivery/Dine-in classifiers.
  async listForManagement(
    branchId: string,
    filters: {
      tab?: 'pending' | 'active' | 'due' | 'history';
      channel?: 'STAFF' | 'ONLINE';
      type?: string;
    },
  ) {
    const tab = filters.tab ?? 'active';
    const statusWhere: Prisma.OrderWhereInput =
      tab === 'pending'
        ? { status: 'OPEN', acceptance: 'PENDING' }
        : // Part-paid bills still open, however old: settle or discount the rest.
          tab === 'due'
          ? { status: 'OPEN', payments: { some: {} } }
          : tab === 'active'
            ? {
                status: { in: ['OPEN', 'BILLED'] },
                acceptance: { not: 'PENDING' },
              }
            : {
                OR: [
                  { status: { in: ['PAID', 'CANCELLED'] } },
                  { acceptance: 'REJECTED' },
                ],
                createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) },
              };
    return this.prisma.order.findMany({
      where: {
        branchId,
        ...statusWhere,
        ...(filters.channel ? { channel: filters.channel } : {}),
        ...(filters.type ? { type: filters.type as never } : {}),
      },
      include: {
        table: true,
        customer: true,
        items: true,
        aggregatorAccount: { select: { id: true, name: true, color: true } },
        payments: { select: { amount: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async acceptOrder(branchId: string, orderId: string, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'OPEN' || order.acceptance !== 'PENDING') {
      throw new ConflictException(
        order.acceptance === 'ACCEPTED'
          ? 'This order was already accepted'
          : order.acceptance === 'REJECTED' || order.status === 'CANCELLED'
            ? 'This order was already declined or cancelled'
            : 'This order is not waiting for acceptance',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      // Compare-and-set: two staff tapping Accept at once (or a double tap)
      // must not both pass, or the kitchen would get the tickets twice.
      const flipped = await tx.order.updateMany({
        where: { id: orderId, status: 'OPEN', acceptance: 'PENDING' },
        data: {
          acceptance: 'ACCEPTED',
          acceptedAt: new Date(),
          acceptedById: userId,
        },
      });
      if (flipped.count === 0) {
        throw new ConflictException(
          'This order was just accepted or declined by someone else',
        );
      }
      if (!this.isDeferred(order.scheduledFor ?? undefined)) {
        // Someone already said yes to this order, so its tickets reach the
        // kitchen accepted rather than asking for a second Accept.
        await this.generateKots(tx, orderId, branchId, order.items, {
          accepted: true,
        });
      }
    });
    this.realtime.emitToBranch(branchId, 'order.updated', {
      id: orderId,
      acceptance: 'ACCEPTED',
    });
    this.realtime.emitToBranch(branchId, 'kot.updated', { orderId });
    await this.audit.record({
      userId,
      action: 'order.accepted',
      entity: 'Order',
      entityId: orderId,
      metadata: { orderNumber: order.orderNumber, type: order.type },
    });
    void this.aggregatorStatus.push(orderId, 'ACCEPTED');
    try {
      await this.notifications.notifyByPermission(branchId, 'kds.manage', {
        type: 'order.new',
        title: 'New online order',
        body: `Order ${order.orderNumber} (${order.type.replace('_', ' ')})`,
        entity: 'Order',
        entityId: orderId,
      });
    } catch (err) {
      this.logger.warn(
        `Failed to notify kitchen of accepted order ${orderId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return this.getOrder(branchId, orderId);
  }

  /**
   * Pay-first table-QR order: staff saw the UPI payment arrive, so the order
   * is accepted (tickets go to the kitchen) and that payment is recorded
   * against the bill in one step.
   */
  async acceptPrepaidOrder(
    branchId: string,
    orderId: string,
    userId: string,
    reference?: string,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      select: { payFirst: true, guestPayRef: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.payFirst) {
      throw new BadRequestException('This order is not a pay-first order');
    }
    await this.acceptOrder(branchId, orderId, userId);
    const { balanceDue } = await this.previewBill(branchId, orderId, {});
    if (balanceDue > 0) {
      await this.checkout(
        branchId,
        orderId,
        userId,
        {
          payments: [
            {
              method: 'UPI',
              amount: balanceDue,
              reference: reference || order.guestPayRef || undefined,
            },
          ],
        },
        { keepTable: true },
      );
    }
    return this.getOrder(branchId, orderId);
  }

  // Declining an incoming order. The order is kept (acceptance REJECTED,
  // status CANCELLED, source ONLINE_DECLINED) with who declined it and why;
  // nothing is deleted.
  async rejectOrder(
    branchId: string,
    orderId: string,
    userId: string,
    reason?: string,
  ) {
    return this.withdrawOrder(branchId, orderId, userId, {
      reason,
      source: 'ONLINE_DECLINED',
      declineIncoming: true,
    });
  }

  /**
   * Owner / administrator: change how a paid bill was paid (Cash -> UPI, a
   * different split). The total stays the same; the old and new split go in
   * the audit log. Payments stay on the bill's own day in the reports.
   */
  async editPaidPayments(
    branchId: string,
    orderId: string,
    actor: SessionUser,
    dto: EditPaymentsDto,
  ) {
    assertOwner(actor, 'change how a paid bill was paid');
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { payments: true, refunds: { select: { id: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'PAID') {
      throw new BadRequestException(
        'Only a paid bill’s payment can be changed',
      );
    }
    const fixed = order.payments.filter((p) =>
      ['GIFT_CARD', 'STORE_CREDIT', 'AGGREGATOR'].includes(p.method),
    );
    if (fixed.length > 0) {
      throw new BadRequestException(
        'This bill was paid with a gift card, the customer’s wallet or a food app - that part cannot be changed here',
      );
    }
    const was = round2(
      order.payments.reduce((s, p) => s + Number(p.amount), 0),
    );
    const now = round2(dto.payments.reduce((s, p) => s + p.amount, 0));
    if (Math.abs(was - now) > 0.009) {
      throw new BadRequestException(
        `The payments must add up to the amount paid, ₹${was.toFixed(2)} (now ₹${now.toFixed(2)})`,
      );
    }
    const at =
      order.payments.reduce<Date | null>(
        (min, p) => (!min || p.createdAt < min ? p.createdAt : min),
        null,
      ) ??
      order.billedAt ??
      new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.deleteMany({ where: { orderId } });
      await tx.payment.createMany({
        data: dto.payments.map((p) => ({
          orderId,
          method: p.method,
          amount: round2(p.amount),
          reference: p.reference || null,
          createdById: actor.id,
          createdAt: at,
        })),
      });
    });
    await this.audit.record({
      userId: actor.id,
      action: 'order.payment_changed',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        from: order.payments.map((p) => ({
          method: p.method,
          amount: Number(p.amount),
        })),
        to: dto.payments.map((p) => ({ method: p.method, amount: p.amount })),
        reason: dto.reason ?? null,
      },
    });
    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    return this.getOrder(branchId, orderId);
  }

  /**
   * Owner / administrator: reopen a paid bill to change it, then settle it
   * again. Its payments are removed (kept in the audit log), the stock it took
   * goes back (the next checkout takes it again) and so do the loyalty points
   * it earned. Not for bills paid with a gift card / the customer's wallet,
   * bills that spent loyalty points, refunded bills or fiscal (VERI*FACTU)
   * invoices - those go through Refund.
   */
  async reopenPaidOrder(
    branchId: string,
    orderId: string,
    actor: SessionUser,
    reason?: string,
  ) {
    assertOwner(actor, 'reopen a paid bill');
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: {
        items: true,
        payments: true,
        refunds: { select: { id: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'PAID') {
      throw new BadRequestException('Only a paid bill can be reopened');
    }
    if (order.refunds.length > 0) {
      throw new BadRequestException(
        'This bill has a refund - it cannot be reopened',
      );
    }
    if (
      order.payments.some((p) =>
        ['GIFT_CARD', 'STORE_CREDIT'].includes(p.method),
      ) ||
      order.loyaltyPointsRedeemed > 0
    ) {
      throw new BadRequestException(
        'This bill used a gift card, wallet balance or loyalty points - use Refund instead',
      );
    }
    if ((await this.verifactu.ordersWithRecords([orderId])).length > 0) {
      throw new BadRequestException(
        'This bill has a fiscal invoice record - use Refund instead',
      );
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const took = await tx.stockMovement.count({
        where: {
          orderId,
          type: 'CONSUMPTION',
          ...(order.reopenedAt ? { createdAt: { gt: order.reopenedAt } } : {}),
        },
      });
      if (took > 0) {
        await this.inventory.restoreForReturn(
          tx,
          branchId,
          actor.id,
          orderId,
          order.items
            .filter((i) => i.status !== 'CANCELLED')
            .map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity })),
        );
      }
      if (order.customerId) {
        await this.loyalty.onRefund(tx, {
          branchId,
          orderId,
          customerId: order.customerId,
          fraction: 1,
        });
        const spend = round2(
          Math.max(
            Number(order.subtotal) -
              Number(order.discountAmount) -
              Number(order.loyaltyDiscountAmount),
            0,
          ),
        );
        await tx.customer.updateMany({
          where: { id: order.customerId, visitCount: { gt: 0 } },
          data: {
            visitCount: { decrement: 1 },
            lifetimeSpend: { decrement: spend },
          },
        });
      }
      await tx.payment.deleteMany({ where: { orderId } });
      const done = await tx.order.updateMany({
        where: { id: orderId, status: 'PAID' },
        data: {
          status: 'OPEN',
          billedAt: null,
          reopenedAt: now,
          loyaltyPointsEarned: 0,
        },
      });
      if (done.count === 0) {
        throw new ConflictException('This bill changed - try again');
      }
      if (order.tableId) {
        await tx.table.updateMany({
          where: { id: order.tableId, status: 'AVAILABLE' },
          data: { status: 'OCCUPIED', statusSince: now },
        });
      }
    });
    await this.audit.record({
      userId: actor.id,
      action: 'order.reopened',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        total: Number(order.totalAmount),
        payments: order.payments.map((p) => ({
          method: p.method,
          amount: Number(p.amount),
        })),
        reason: reason ?? null,
      },
    });
    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    if (order.tableId) {
      this.realtime.emitToBranch(branchId, 'table.updated', {
        id: order.tableId,
      });
    }
    return this.getOrder(branchId, orderId);
  }

  // Permanently removes finished (PAID / CANCELLED) orders. Admin-only twice
  // over — the orders.delete permission AND an OWNER/ADMINISTRATOR role — and
  // the caller must re-enter their own password. Each removed order leaves an
  // audit row carrying a snapshot so the sale can still be reconstructed.
  async deleteFinishedOrders(
    branchId: string,
    actor: SessionUser,
    orderIds: string[],
    password: string,
  ) {
    if (!['OWNER', 'ADMINISTRATOR'].includes(actor.roleName)) {
      throw new ForbiddenException('Only an admin can delete transactions');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { passwordHash: true },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ForbiddenException('Incorrect admin password');
    }

    const ids = [...new Set(orderIds)];
    const orders = await this.prisma.order.findMany({
      where: { id: { in: ids }, branchId },
      include: { items: true, payments: true },
    });
    if (orders.length !== ids.length) {
      throw new NotFoundException('Some selected transactions no longer exist');
    }
    const live = orders.filter(
      (o) => !['PAID', 'CANCELLED'].includes(o.status),
    );
    if (live.length > 0) {
      throw new BadRequestException(
        `Only finished transactions can be deleted — ${live
          .map((o) => `#${o.orderNumber}`)
          .join(', ')} still in progress`,
      );
    }

    const invoiced = await this.verifactu.ordersWithRecords(ids);
    if (invoiced.length > 0) {
      throw new BadRequestException(
        'Sales with a VERI*FACTU invoice cannot be deleted - the fiscal log must keep them. Refund the sale instead.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.auditLog.createMany({
        data: orders.map((o) => ({
          userId: actor.id,
          action: 'order.deleted',
          entity: 'Order',
          entityId: o.id,
          metadata: {
            orderNumber: o.orderNumber,
            status: o.status,
            type: o.type,
            totalAmount: o.totalAmount.toString(),
            createdAt: o.createdAt.toISOString(),
            items: o.items.map((i) => `${i.quantity}x ${i.nameSnapshot}`),
            payments: o.payments.map((p) => ({
              method: p.method,
              amount: p.amount.toString(),
            })),
          },
        })),
      });
      await tx.order.deleteMany({ where: { id: { in: ids }, branchId } });
    });
    this.realtime.emitToBranch(branchId, 'order.deleted', { orderIds: ids });
    return { deleted: ids.length };
  }

  // Frees a table only when nothing else is still open on it. Two bills can
  // share a table (a second round opened separately, a QR order), so "this
  // order is done" must not blank the table out from under the other one.
  private async releaseTableIfIdle(
    tx: Prisma.TransactionClient,
    tableId: string | null,
    exceptOrderId: string,
  ) {
    if (!tableId) return;
    const stillOpen = await tx.order.count({
      where: { tableId, status: 'OPEN', id: { not: exceptOrderId } },
    });
    if (stillOpen === 0) {
      await tx.table.update({
        where: { id: tableId },
        data: { status: 'AVAILABLE', statusSince: new Date() },
      });
    }
  }

  async printerTarget(branchId: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        printerConnection: true,
        printerHost: true,
        printerPort: true,
      },
    });
    return (
      branch ?? {
        printerConnection: 'USB',
        printerHost: null,
        printerPort: 9100,
      }
    );
  }

  // Cancels an unpaid order. Rules (unchanged): only OPEN orders, and not
  // once the kitchen has started cooking. An OPEN order has taken no payment
  // and no stock (stock leaves at checkout), so there is nothing to reverse;
  // paid orders go through refund() instead. The status flip is conditional on
  // OPEN, so a checkout racing this call can never end up both PAID and
  // CANCELLED.
  async cancelOrder(
    branchId: string,
    orderId: string,
    userId: string,
    reason?: string,
    options: { source?: 'STAFF' | 'CUSTOMER'; confirmStarted?: boolean } = {},
  ) {
    return this.withdrawOrder(branchId, orderId, userId, {
      reason,
      source: options.source ?? 'STAFF',
      confirmStarted: options.confirmStarted,
    });
  }

  // The one path that takes an order off the floor, whoever asked for it:
  // staff, the guest, the kitchen refusing the only ticket, or a declined
  // online order. The record always stays (status CANCELLED + source + reason
  // + who/when + audit row); money and stock are untouched because neither
  // has moved before payment.
  private async withdrawOrder(
    branchId: string,
    orderId: string,
    userId: string,
    options: {
      reason?: string;
      source: 'STAFF' | 'CUSTOMER' | 'KITCHEN_REJECTED' | 'ONLINE_DECLINED';
      confirmStarted?: boolean;
      declineIncoming?: boolean;
    },
  ) {
    const reason = options.reason?.trim() || undefined;
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { kots: true, payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (options.declineIncoming) {
      if (order.status !== 'OPEN' || order.acceptance !== 'PENDING') {
        throw new ConflictException(
          'This order is not waiting for acceptance - it may already have been accepted or declined',
        );
      }
    } else if (order.status !== 'OPEN') {
      throw new BadRequestException(
        order.status === 'PAID'
          ? 'This bill is already paid - use Refund to reverse it'
          : 'Only an open order can be cancelled',
      );
    }
    if (order.payments.length > 0) {
      throw new BadRequestException(
        'This order already has a payment - refund it instead of cancelling',
      );
    }
    const statuses = order.kots.map((k) => k.status);
    if (statuses.includes('SERVED')) {
      throw new BadRequestException(
        'Part of this order was already served - remove the items that were not served instead of cancelling it',
      );
    }
    const alreadyStarted = statuses.some((st) =>
      (KOT_STARTED_STATUSES as readonly string[]).includes(st),
    );
    if (alreadyStarted && !options.confirmStarted) {
      throw new ConflictException({
        statusCode: 409,
        code: 'KITCHEN_STARTED',
        message:
          'The kitchen has already started this order. Confirm to cancel it anyway - the food in progress will be wasted.',
      });
    }
    // A reason is optional: staff often cancel on the spot with no time to type.

    await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.order.updateMany({
        where: {
          id: orderId,
          status: 'OPEN',
          ...(options.declineIncoming ? { acceptance: 'PENDING' } : {}),
        },
        data: {
          status: 'CANCELLED',
          cancelReason: reason ?? null,
          cancelledAt: new Date(),
          cancelledById: userId,
          cancelSource: options.source,
          ...(options.declineIncoming ? { acceptance: 'REJECTED' } : {}),
        },
      });
      if (flipped.count === 0) {
        throw new ConflictException(
          'This order was just paid or changed - refresh and check it',
        );
      }
      await tx.kot.updateMany({
        where: {
          orderId,
          status: { notIn: ['SERVED', 'CANCELLED', 'REJECTED'] },
        },
        data: { status: 'CANCELLED' },
      });
      await tx.kotItem.updateMany({
        where: {
          kot: { orderId },
          status: { notIn: ['SERVED', 'CANCELLED'] },
        },
        data: { status: 'CANCELLED' },
      });
      await this.releaseTableIfIdle(tx, order.tableId, orderId);
    });

    this.emitOrderWithdrawn(branchId, orderId, order.tableId);

    await this.audit.record({
      userId,
      action: options.declineIncoming ? 'order.declined' : 'order.cancelled',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        tableId: order.tableId,
        type: order.type,
        source: options.source,
        reason: reason ?? null,
        kitchenStarted: alreadyStarted,
        ticketStatuses: statuses,
        total: order.totalAmount.toString(),
      },
    });
    void this.withCustomer(orderId, {
      orderId,
      orderNumber: order.orderNumber,
      type: order.type,
    }).then((data) =>
      this.webhooks.emitForBranch(branchId, 'order.cancelled', data),
    );
    void this.aggregatorStatus.push(
      orderId,
      options.declineIncoming || options.source === 'ONLINE_DECLINED'
        ? 'REJECTED'
        : 'CANCELLED',
    );

    return this.getOrder(branchId, orderId);
  }

  /**
   * Adds who the order is for (customer or guest name, phone) and its table
   * to webhook data, so e.g. a WhatsApp "thank you" can go out on order.paid.
   */
  private async withCustomer<T extends object>(orderId: string, data: T) {
    try {
      const o = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: {
          guestName: true,
          deliveryPhone: true,
          customer: { select: { id: true, name: true, phone: true } },
          table: { select: { number: true } },
        },
      });
      return {
        ...data,
        customerId: o?.customer?.id ?? null,
        customerName: o?.customer?.name || o?.guestName || null,
        customerPhone: o?.customer?.phone || o?.deliveryPhone || null,
        tableNumber: o?.table?.number ?? null,
      };
    } catch {
      return {
        ...data,
        customerId: null,
        customerName: null,
        customerPhone: null,
        tableNumber: null,
      };
    }
  }

  private emitOrderWithdrawn(
    branchId: string,
    orderId: string,
    tableId: string | null,
  ) {
    this.realtime.emitToBranch(branchId, 'order.updated', {
      id: orderId,
      status: 'CANCELLED',
    });
    this.realtime.emitToBranch(branchId, 'kot.updated', { orderId });
    if (tableId) {
      this.realtime.emitToBranch(branchId, 'table.updated', { id: tableId });
    }
  }

  private async recomputeTotals(tx: Prisma.TransactionClient, orderId: string) {
    const items = await tx.orderItem.findMany({ where: { orderId } });
    const totals = computeOrderTotals(
      items.map((item) =>
        priceLine({
          quantity: item.quantity,
          unitPriceInclusive: Number(item.lineTotal) / item.quantity,
          taxRatePercent: Number(item.taxRateSnapshot),
        }),
      ),
    );
    await tx.order.update({
      where: { id: orderId },
      data: {
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        totalAmount: totals.subtotal,
      },
    });
  }

  private async editableOrder(branchId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { items: true, payments: { select: { id: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'OPEN') {
      throw new BadRequestException(
        order.status === 'PAID'
          ? 'This bill is paid and cannot be edited - use Refund to correct it'
          : 'Only an open bill can be edited',
      );
    }
    this.assertNoPayments(order);
    return order;
  }

  // Once a part-payment is on a bill its figures are fixed (see resolveBill),
  // so lines can no longer be added, changed or removed under it.
  private assertNoPayments(order: { payments: unknown[] }) {
    if (order.payments.length > 0) {
      throw new ConflictException(
        'A payment has already been taken on this bill - settle the balance, or refund, before changing the items',
      );
    }
  }

  // Header corrections on an open bill. Moving to another table keeps the
  // order (and its tickets) intact and fixes both tables' status together.
  async updateOrder(
    branchId: string,
    orderId: string,
    userId: string,
    dto: UpdateOrderDto,
  ) {
    const order = await this.editableOrder(branchId, orderId);

    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, branchId },
        select: { id: true },
      });
      if (!customer) throw new BadRequestException('Customer not found');
    }

    const moving = dto.tableId && dto.tableId !== order.tableId;
    if (moving) {
      if (order.type !== 'DINE_IN') {
        throw new BadRequestException('Only dine-in bills have a table');
      }
      const target = await this.prisma.table.findFirst({
        where: { id: dto.tableId, floor: { branchId } },
      });
      if (!target) throw new BadRequestException('Table not found');
      if (target.status === 'OUT_OF_SERVICE') {
        throw new BadRequestException('That table is out of service');
      }
      const occupant = await this.prisma.order.findFirst({
        where: { tableId: target.id, status: 'OPEN', id: { not: orderId } },
        select: { orderNumber: true },
      });
      if (occupant) {
        throw new ConflictException(
          `That table already has open bill #${occupant.orderNumber} - merge the bills instead`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          ...(moving ? { tableId: dto.tableId } : {}),
          ...(dto.guestName !== undefined ? { guestName: dto.guestName } : {}),
          ...(dto.guestCount !== undefined
            ? { guestCount: dto.guestCount }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(dto.customerId !== undefined
            ? { customerId: dto.customerId }
            : {}),
        },
      });
      if (moving) {
        await tx.table.update({
          where: { id: dto.tableId },
          data: { status: 'OCCUPIED', statusSince: new Date() },
        });
        await this.releaseTableIfIdle(tx, order.tableId, orderId);
      }
    });

    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    this.realtime.emitToBranch(branchId, 'kot.updated', { orderId });
    if (moving) {
      for (const id of [order.tableId, dto.tableId]) {
        if (id) this.realtime.emitToBranch(branchId, 'table.updated', { id });
      }
    }
    await this.audit.record({
      userId,
      action: moving ? 'order.table_changed' : 'order.edited',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        changes: dto as unknown as Prisma.InputJsonValue,
        fromTableId: order.tableId,
      },
    });
    return this.getOrder(branchId, orderId);
  }

  // The kitchen must not lose track of food it is already making, so a line
  // can only be lowered/removed while its ticket is still queued.
  private async assertLineNotStarted(
    tx: Prisma.TransactionClient,
    itemId: string,
  ) {
    const started = await tx.kotItem.findFirst({
      where: {
        orderItemId: itemId,
        OR: [
          { status: { in: ['PREPARING', 'READY', 'SERVED'] } },
          { kot: { status: { in: ['PREPARING', 'READY', 'SERVED'] } } },
        ],
      },
    });
    if (started) {
      throw new ConflictException(
        'The kitchen has already started this item - it can no longer be changed here',
      );
    }
  }

  /**
   * The kitchen already has this line on a printed KOT: what a correction
   * slip should say if staff choose to print one. Null when no printed
   * ticket had it (the change shows on the Kitchen Display by itself).
   */
  private async kitchenCorrection(
    item: {
      id: string;
      nameSnapshot: string;
      quantity: number;
      kitchenNote: string | null;
    },
    to: number,
  ): Promise<KitchenCorrection | null> {
    const ki = await this.prisma.kotItem.findFirst({
      where: {
        orderItemId: item.id,
        kot: {
          printedCount: { gt: 0 },
          status: { notIn: ['CANCELLED', 'REJECTED'] },
        },
      },
      orderBy: { kot: { createdAt: 'desc' } },
      select: {
        kot: {
          select: {
            kotNo: true,
            stationId: true,
            station: { select: { name: true, printerName: true } },
          },
        },
      },
    });
    if (!ki) return null;
    const mods = await this.prisma.orderItemModifier.findMany({
      where: { orderItemId: item.id },
      select: { nameSnapshot: true },
    });
    const note = [
      ...mods.map((m) => m.nameSnapshot),
      ...(item.kitchenNote ? [item.kitchenNote] : []),
    ].join(', ');
    return {
      itemName: item.nameSnapshot,
      note: note || null,
      from: item.quantity,
      to,
      kotNo: ki.kot.kotNo,
      stationId: ki.kot.stationId,
      stationName: ki.kot.station?.name ?? null,
      printerName: ki.kot.station?.printerName ?? null,
    };
  }

  async updateOrderItem(
    branchId: string,
    orderId: string,
    itemId: string,
    userId: string,
    dto: UpdateOrderItemDto,
    actor?: SessionUser,
  ) {
    const order = await this.editableOrder(branchId, orderId);
    const item = order.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Item not found on this bill');
    if (dto.quantity > item.quantity) {
      throw new BadRequestException(
        'To order more, add the item again so the kitchen gets a new ticket',
      );
    }
    if (dto.quantity === item.quantity) return this.getOrder(branchId, orderId);
    const { approver, afterKot } = await this.itemControl(
      branchId,
      order,
      item,
      actor,
      dto.reason,
      dto.approval,
    );
    const kitchenCorrection = await this.kitchenCorrection(item, dto.quantity);

    await this.prisma.$transaction(async (tx) => {
      await this.assertLineNotStarted(tx, itemId);
      const unit = Number(item.lineTotal) / item.quantity;
      await tx.orderItem.update({
        where: { id: itemId },
        data: {
          quantity: dto.quantity,
          lineTotal: round2(unit * dto.quantity),
        },
      });
      await this.recomputeTotals(tx, orderId);
    });

    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    this.realtime.emitToBranch(branchId, 'kot.updated', { orderId });
    await this.audit.record({
      userId,
      action: 'order.item_changed',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        item: item.nameSnapshot,
        from: item.quantity,
        to: dto.quantity,
        reason: dto.reason ?? null,
        // For Reports > Removed items.
        menuItemId: item.menuItemId,
        amount: round2(
          (Number(item.lineTotal) / item.quantity) *
            (item.quantity - dto.quantity),
        ),
        afterKot,
        approvedById: approver?.onBehalf ? approver.id : null,
        approvedBy: approver?.onBehalf ? approver.name : null,
      },
    });
    if (afterKot) {
      await this.controls.notify(
        await this.controls.forBranch(branchId),
        branchId,
        `Item reduced on bill #${order.orderNumber}`,
        `${item.nameSnapshot}: ${item.quantity} → ${dto.quantity}${actor ? ` by ${actor.name}` : ''}${approver?.onBehalf ? `, approved by ${approver.name}` : ''}${dto.reason ? ` (${dto.reason})` : ''}`,
        orderId,
      );
    }
    return {
      ...(await this.getOrder(branchId, orderId)),
      kitchenCorrection,
    };
  }

  async removeOrderItem(
    branchId: string,
    orderId: string,
    itemId: string,
    userId: string,
    reason?: string,
    keepOpen = false,
    actor?: SessionUser,
    approval?: BillApprovalDto,
  ) {
    const order = await this.editableOrder(branchId, orderId);
    const item = order.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Item not found on this bill');
    if (order.items.length === 1 && !keepOpen) {
      throw new BadRequestException(
        'This is the only item - cancel the order instead',
      );
    }
    const { approver, afterKot } = await this.itemControl(
      branchId,
      order,
      item,
      actor,
      reason,
      approval,
    );

    // Before the delete: which printed KOT had it (its ticket may be emptied).
    const kitchenCorrection = await this.kitchenCorrection(item, 0);

    await this.prisma.$transaction(async (tx) => {
      await this.assertLineNotStarted(tx, itemId);
      await tx.orderItem.delete({ where: { id: itemId } });
      // A ticket left with nothing on it is cancelled, not left dangling.
      const empty = await tx.kot.findMany({
        where: { orderId, items: { none: {} }, status: { not: 'CANCELLED' } },
        select: { id: true },
      });
      if (empty.length > 0) {
        await tx.kot.updateMany({
          where: { id: { in: empty.map((k) => k.id) } },
          data: { status: 'CANCELLED' },
        });
      }
      await this.recomputeTotals(tx, orderId);
    });

    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    this.realtime.emitToBranch(branchId, 'kot.updated', { orderId });
    await this.audit.record({
      userId,
      action: 'order.item_removed',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        item: item.nameSnapshot,
        quantity: item.quantity,
        lineTotal: item.lineTotal.toString(),
        reason,
        menuItemId: item.menuItemId,
        amount: Number(item.lineTotal),
        afterKot,
        approvedById: approver?.onBehalf ? approver.id : null,
        approvedBy: approver?.onBehalf ? approver.name : null,
      },
    });
    if (afterKot) {
      await this.controls.notify(
        await this.controls.forBranch(branchId),
        branchId,
        `Item removed from bill #${order.orderNumber}`,
        `${item.quantity} × ${item.nameSnapshot} (₹${Number(item.lineTotal).toFixed(2)})${actor ? ` by ${actor.name}` : ''}${approver?.onBehalf ? `, approved by ${approver.name}` : ''}${reason ? ` (${reason})` : ''}`,
        orderId,
      );
    }
    return {
      ...(await this.getOrder(branchId, orderId)),
      kitchenCorrection,
    };
  }

  async previewDiscount(
    branchId: string,
    orderId: string,
    couponCode?: string,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId, status: 'OPEN' },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Open order not found');
    const subtotal = round2(
      order.items.reduce((sum, i) => sum + Number(i.lineTotal), 0),
    );
    const d = await this.marketing.resolveCheckoutDiscount(
      branchId,
      subtotal,
      couponCode,
      new Date(),
      this.discountContext(order, order.customerId),
    );
    return {
      amount: d.amount,
      couponCode: d.couponCode ?? null,
      promotionName: d.promotionName ?? null,
      breakdown: d.breakdown ?? [],
    };
  }

  /** What the discount engine needs from an order: items, type, customer. */
  private discountContext(
    order: {
      type: string;
      fromStorefront: boolean;
      items: {
        menuItemId: string;
        quantity: number;
        lineTotal: Prisma.Decimal | number;
      }[];
    },
    customerId: string | null,
  ) {
    return {
      lines: order.items.map((i) => ({
        menuItemId: i.menuItemId,
        quantity: i.quantity,
        lineTotal: Number(i.lineTotal),
      })),
      orderType: order.type,
      fromStorefront: order.fromStorefront,
      customerId,
    };
  }

  // Everything that decides what a bill comes to, from the order as it stands
  // plus what the cashier entered. Once a payment has been taken the figures
  // are locked to what was stored then (a later round of payments must settle
  // the same bill). The one adjustment still taken then is a flat discount on
  // what is left to pay (`discountFlat`, at most the balance); anything else
  // is refused rather than ignored.
  private async resolveBill(
    branchId: string,
    order: Prisma.OrderGetPayload<{
      include: { items: true; payments: true; customer: true };
    }>,
    adj: BillPreviewDto,
    customerId: string | null,
  ) {
    const paid = round2(
      order.payments.reduce((sum, p) => sum + Number(p.amount), 0),
    );
    const locked = order.payments.length > 0;
    if (locked) {
      const otherAsked =
        (adj.discountPercent ?? 0) > 0 ||
        (adj.tipAmount ?? 0) > 0 ||
        (adj.loyaltyPointsToRedeem ?? 0) > 0 ||
        !!adj.loyaltyRewardId ||
        !!adj.couponCode;
      if (otherAsked) {
        throw new BadRequestException(
          'After a part payment only a discount in ₹ on the balance can be given - discount %, tip, coupons and loyalty points are locked',
        );
      }
      const stored: Bill = {
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discountAmount),
        discountPercent: discountPercentOf(
          Number(order.subtotal),
          Number(order.discountAmount),
        ),
        taxAmount: Number(order.taxAmount),
        loyaltyDiscountAmount: Number(order.loyaltyDiscountAmount),
        tipAmount: Number(order.tipAmount),
        deliveryFee: Number(order.deliveryFee),
        takeawayCharge: Number(order.takeawayCharge),
        totalDue: Number(order.totalAmount),
      };
      const due = round2(Math.max(stored.totalDue - paid, 0));
      const askedFlat = round2(adj.discountFlat ?? 0);
      if (askedFlat > due) {
        throw new BadRequestException(
          `The discount (${askedFlat}) cannot be more than the balance due (${due})`,
        );
      }
      let bill = stored;
      if (askedFlat > 0) {
        const after = withRestAsDiscount(stored, askedFlat);
        bill = {
          ...stored,
          discountAmount: after.discountAmount,
          discountPercent: discountPercentOf(
            stored.subtotal,
            after.discountAmount,
          ),
          taxAmount: after.taxAmount,
          totalDue: after.totalAmount,
        };
      }
      return {
        bill,
        locked,
        balanceDiscount: askedFlat,
        paid,
        auto: { amount: 0 } as {
          amount: number;
          couponId?: string;
          couponCode?: string | null;
          promotionName?: string | null;
          ruleIds?: string[];
          breakdown?: { label: string; amount: number }[];
        },
        pointsToRedeem: order.loyaltyPointsRedeemed,
        rewardId: order.loyaltyRewardId,
      };
    }

    const branch = await this.prisma.branch.findUniqueOrThrow({
      where: { id: branchId },
      include: { restaurant: true },
    });
    const lines = order.items.map((item) =>
      priceLine({
        quantity: item.quantity,
        unitPriceInclusive: Number(item.lineTotal) / item.quantity,
        taxRatePercent: Number(item.taxRateSnapshot),
      }),
    );
    // Coupon / happy-hour discount, worked out on the bill's own subtotal and
    // added to any manual discount. A bad coupon code throws here, before
    // anything is charged. A food-app order is priced by the app: the
    // restaurant's own offers never apply to it.
    const auto: Awaited<
      ReturnType<MarketingService['resolveCheckoutDiscount']>
    > = order.aggregatorAccountId
      ? { amount: 0 }
      : await this.marketing.resolveCheckoutDiscount(
          branchId,
          round2(lines.reduce((sum, l) => sum + l.lineTotal, 0)),
          adj.couponCode,
          new Date(),
          this.discountContext(order, customerId),
        );
    const billInput = {
      lines,
      discountPercent: adj.discountPercent,
      discountFlat: adj.discountFlat,
      autoDiscount: auto.amount,
      tip: adj.tipAmount,
      deliveryFee: Number(order.deliveryFee),
      // Zomato / Swiggy orders are priced and paid on the aggregator's side.
      takeawayCharge:
        order.aggregator || order.aggregatorAccountId
          ? 0
          : await this.takeawayChargeFor(order.id, order.type, branch),
    };
    // Points / a reward are checked against the program's rules (minimum,
    // balance, most of the bill they may pay for) on the discounted bill.
    const base = computeBill({ ...billInput, loyaltyDiscountRequested: 0 });
    const redeem = await this.loyalty.quoteRedeem(branchId, {
      customerId,
      points: adj.loyaltyPointsToRedeem ?? 0,
      rewardId: adj.loyaltyRewardId,
      billAmount: round2(base.subtotal - base.discountAmount),
    });
    const bill = redeem.amount
      ? computeBill({ ...billInput, loyaltyDiscountRequested: redeem.amount })
      : base;
    return {
      bill,
      locked,
      balanceDiscount: 0,
      paid,
      auto,
      pointsToRedeem: redeem.points,
      rewardId: redeem.rewardId,
      rewardName: redeem.rewardName,
    };
  }

  /** Takeaway charge for an open bill, from the current item/category/branch settings. */
  private async takeawayChargeFor(
    orderId: string,
    orderType: string,
    branch: {
      takeawayChargePerOrder: Prisma.Decimal | number;
      takeawayChargeOnDelivery: boolean;
    },
  ) {
    if (!appliesTakeawayCharge(orderType, branch.takeawayChargeOnDelivery))
      return 0;
    const items = await this.prisma.orderItem.findMany({
      where: { orderId, status: { not: 'CANCELLED' } },
      select: {
        quantity: true,
        menuItem: {
          select: {
            takeawayCharge: true,
            category: { select: { takeawayCharge: true } },
          },
        },
      },
    });
    return computeTakeawayCharge({
      orderType,
      perOrder: Number(branch.takeawayChargePerOrder),
      onDelivery: branch.takeawayChargeOnDelivery,
      lines: items.map((i) => ({
        quantity: i.quantity,
        itemCharge:
          i.menuItem.takeawayCharge === null
            ? null
            : Number(i.menuItem.takeawayCharge),
        categoryCharge:
          i.menuItem.category.takeawayCharge === null
            ? null
            : Number(i.menuItem.category.takeawayCharge),
      })),
    });
  }

  // The figures a bill would settle at right now - what the Print Bill button
  // and the payment summary show. Read-only: nothing is saved, no status
  // changes, so it can be run any number of times.
  async previewBill(branchId: string, orderId: string, adj: BillPreviewDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { items: true, payments: true, customer: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('This order was cancelled');
    }
    if (order.status === 'PAID') {
      const total = Number(order.totalAmount);
      return {
        locked: true,
        status: order.status,
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discountAmount),
        discountPercent: discountPercentOf(
          Number(order.subtotal),
          Number(order.discountAmount),
        ),
        discountType: order.discountType,
        discountValue: order.discountValue ? Number(order.discountValue) : null,
        couponCode: order.couponCode,
        promotionName: order.promotionName,
        taxAmount: Number(order.taxAmount),
        loyaltyPointsRedeemed: order.loyaltyPointsRedeemed,
        loyaltyDiscountAmount: Number(order.loyaltyDiscountAmount),
        tipAmount: Number(order.tipAmount),
        deliveryFee: Number(order.deliveryFee),
        takeawayCharge: Number(order.takeawayCharge),
        totalDue: total,
        amountPaid: total,
        balanceDue: 0,
      };
    }
    const customerId = order.customerId;
    const resolved = await this.resolveBill(branchId, order, adj, customerId);
    const { bill, locked, paid, auto, pointsToRedeem } = resolved;
    const entry = locked
      ? order.discountType
        ? {
            type: order.discountType,
            value: Number(order.discountValue ?? 0),
          }
        : null
      : manualDiscountEntry(adj.discountPercent ?? 0, adj.discountFlat ?? 0);
    return {
      locked,
      status: order.status,
      ...bill,
      discountType: entry?.type ?? null,
      discountValue: entry?.value ?? null,
      couponCode: locked ? order.couponCode : (auto.couponCode ?? null),
      promotionName: locked
        ? order.promotionName
        : (auto.promotionName ?? null),
      discountBreakdown: locked ? [] : (auto.breakdown ?? []),
      loyaltyPointsRedeemed:
        bill.loyaltyDiscountAmount > 0 ? pointsToRedeem : 0,
      loyaltyRewardId:
        bill.loyaltyDiscountAmount > 0 ? (resolved.rewardId ?? null) : null,
      loyaltyRewardName:
        bill.loyaltyDiscountAmount > 0 && 'rewardName' in resolved
          ? (resolved.rewardName ?? null)
          : null,
      amountPaid: paid,
      balanceDue: Math.max(round2(bill.totalDue - paid), 0),
    };
  }

  // Receipt data plus the numbers to print for it. A paid order prints what
  // was stored; an open one prints the bill as previewed, marked provisional,
  // so the paper always matches what Complete Payment will charge.
  /** Which branch an order belongs to (public invoice link). */
  branchOfOrder(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      select: { branchId: true },
    });
  }

  async getBillForPrint(
    branchId: string,
    orderId: string,
    adj: BillPreviewDto,
  ) {
    const [order, view] = await Promise.all([
      this.getReceiptData(branchId, orderId),
      this.previewBill(branchId, orderId, adj),
    ]);
    const open = order.status !== 'PAID';
    return {
      order,
      overrides: {
        subtotal: view.subtotal,
        discountAmount: view.discountAmount,
        discountPercent: view.discountPercent,
        taxAmount: view.taxAmount,
        tipAmount: view.tipAmount,
        deliveryFee: view.deliveryFee,
        takeawayCharge: view.takeawayCharge,
        loyaltyPointsRedeemed: view.loyaltyPointsRedeemed,
        loyaltyDiscountAmount: view.loyaltyDiscountAmount,
        totalAmount: view.totalDue,
        amountPaid: view.amountPaid,
        balanceDue: view.balanceDue,
        isProvisional: open,
      },
    };
  }

  async recordBillPrinted(branchId: string, orderId: string, userId: string) {
    await this.prisma.order.updateMany({
      where: { id: orderId, branchId, status: 'OPEN' },
      data: { billPrintedAt: new Date() },
    });
    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });
    await this.audit.record({
      userId,
      action: 'order.bill_printed',
      entity: 'Order',
      entityId: orderId,
      metadata: { branchId },
    });
  }

  /**
   * Bill controls at settle time: closing a bill with nothing collected, or a
   * manual discount above the restaurant's limit, needs approval. Food-app
   * orders are priced and paid on the app, so they are left alone.
   */
  private async checkoutControl(
    branchId: string,
    order: {
      id: string;
      orderNumber: string;
      aggregatorAccountId: string | null;
    },
    f: {
      actor?: SessionUser;
      dto: CheckoutDto;
      bill: { subtotal: number; discountAmount: number; totalDue: number };
      locked: boolean;
      balance: number;
      paid: number;
      autoAmount: number;
    },
  ) {
    if (!f.actor || order.aggregatorAccountId) return null;
    const controls = await this.controls.forBranch(branchId);
    if (!controls.blockZeroBill && controls.maxDiscountPercent == null) {
      return null;
    }
    const payingNow = round2(
      f.dto.payments.reduce((sum, p) => sum + p.amount, 0),
    );
    const rest = f.dto.restAsDiscount
      ? round2(Math.max(f.balance - payingNow, 0))
      : 0;
    // The bill closes now unless this only records a part payment.
    const closes =
      !!f.dto.restAsDiscount || !f.dto.allowPartial || payingNow >= f.balance;
    const needs: string[] = [];
    if (
      controls.blockZeroBill &&
      closes &&
      f.paid + payingNow <= 0 &&
      !f.dto.giftCardCode
    ) {
      needs.push('closing this bill with ₹0 collected');
    }
    const manual = round2(
      (f.locked
        ? f.bill.discountAmount
        : f.bill.discountAmount - f.autoAmount) + rest,
    );
    if (
      controls.maxDiscountPercent != null &&
      manual > 0 &&
      f.bill.subtotal > 0 &&
      (manual / f.bill.subtotal) * 100 > controls.maxDiscountPercent + 0.001
    ) {
      needs.push(
        `a discount of ₹${manual.toFixed(2)} (${((manual / f.bill.subtotal) * 100).toFixed(1)}%), above the ${controls.maxDiscountPercent}% limit`,
      );
    }
    const approver = await this.controls.authorize(
      f.actor,
      needs,
      f.dto.approval,
    );
    if (!approver) return null;
    if (approver.onBehalf || needs.length > 0) {
      await this.audit.record({
        userId: f.actor.id,
        action: 'order.bill_approved',
        entity: 'Order',
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          needs,
          discount: manual,
          collected: round2(f.paid + payingNow),
          approvedById: approver.onBehalf ? approver.id : null,
          approvedBy: approver.onBehalf ? approver.name : null,
        },
      });
      await this.controls.notify(
        controls,
        branchId,
        `Bill #${order.orderNumber} needed approval`,
        `${needs.join('; ')} - by ${f.actor.name}${approver.onBehalf ? `, approved by ${approver.name}` : ''}`,
        order.id,
      );
    }
    return approver;
  }

  async checkout(
    branchId: string,
    orderId: string,
    userId: string,
    dto: CheckoutDto,
    // Pay-first QR orders are paid before the meal: the guests are still at
    // the table, so it stays occupied.
    // `actor`: the person at the till, for the restaurant's bill controls
    // (system paths such as a pay-first QR payment leave it out).
    opts: { keepTable?: boolean; actor?: SessionUser } = {},
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      include: { items: true, customer: true, payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    // A retry of an attempt that already went through gets that result back.
    if (dto.requestId) {
      const replay = order.payments.some(
        (p) => p.clientRequestId === dto.requestId,
      );
      if (replay) return this.checkoutResult(branchId, orderId);
    }
    if (order.status !== 'OPEN') {
      throw new BadRequestException('Order is not open for checkout');
    }
    // Accepting is a separate decision from paying: an incoming order nobody
    // has accepted yet cannot be settled.
    if (order.acceptance === 'PENDING') {
      throw new ConflictException(
        'This order has not been accepted yet - accept it before taking payment',
      );
    }

    // Food-app orders are paid on the app: settled only as "Paid via app",
    // and that method means nothing on any other bill.
    const viaApp = dto.payments.some((p) => p.method === 'AGGREGATOR');
    const app = order.aggregatorAccountId
      ? await this.prisma.aggregatorAccount.findUniqueOrThrow({
          where: { id: order.aggregatorAccountId },
        })
      : null;
    if (app) {
      if (
        dto.giftCardCode ||
        dto.payments.some((p) => p.method !== 'AGGREGATOR')
      )
        throw new BadRequestException(
          `This is a ${app.name} order: it is paid on ${app.name}, not at the counter`,
        );
    } else if (viaApp) {
      throw new BadRequestException('Paid via app is only for food-app orders');
    }
    if (app && dto.restAsDiscount) {
      throw new BadRequestException(
        `A ${app.name} order cannot be discounted at the counter`,
      );
    }

    const branch = await this.prisma.branch.findUniqueOrThrow({
      where: { id: branchId },
      include: { restaurant: true },
    });

    // A customer can be attached at billing time instead of when the order
    // was opened — walk-ins don't need a name up front, staff can add one
    // once the guest is ready to pay. Falls back to whatever was already on
    // the order (e.g. attached via QR order or set at cart time).
    let effectiveCustomerId = order.customerId;
    if (!effectiveCustomerId && dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, branchId },
      });
      if (!customer) throw new BadRequestException('Customer not found');
      effectiveCustomerId = customer.id;
    }

    const {
      bill,
      locked,
      balanceDiscount,
      paid,
      auto,
      pointsToRedeem,
      rewardId,
      rewardName,
    } = await this.resolveBill(branchId, order, dto, effectiveCustomerId);
    const balance = round2(bill.totalDue - paid);
    const entry = manualDiscountEntry(
      dto.discountPercent ?? 0,
      dto.discountFlat ?? 0,
    );
    await this.checkoutControl(branchId, order, {
      actor: opts.actor,
      dto,
      bill,
      locked,
      balance,
      paid,
      autoAmount: auto.amount,
    });

    let kitchenFinished = 0;
    let stockSkipped: { menuItemId: string; name: string; reason: string }[] =
      [];
    let settlement!: ReturnType<typeof settlePayments>;
    let restDiscount = 0;
    let loyaltyNote: {
      points: number;
      cashback: number;
      bonus: number;
    } | null = null;
    try {
      await this.prisma.$transaction(async (tx) => {
        let actualPointsRedeemed = order.loyaltyPointsRedeemed;
        let loyaltyDiscountAmount = Number(order.loyaltyDiscountAmount);

        if (!locked) {
          loyaltyDiscountAmount = 0;
          actualPointsRedeemed = 0;
          if (auto.couponId) {
            await this.marketing.redeemCoupon(tx, auto.couponId);
          }
          if (auto.ruleIds?.length) {
            await this.marketing.redeemRules(tx, auto.ruleIds);
          }
          if (
            pointsToRedeem > 0 &&
            effectiveCustomerId &&
            bill.loyaltyDiscountAmount > 0
          ) {
            actualPointsRedeemed = pointsToRedeem;
            loyaltyDiscountAmount = bill.loyaltyDiscountAmount;
            // Guarded atomic decrement + ledger row (see LoyaltyService).
            await this.loyalty.redeem(tx, {
              branchId,
              customerId: effectiveCustomerId,
              orderId,
              points: pointsToRedeem,
              note: rewardName ? `Reward: ${rewardName}` : undefined,
              userId,
            });
          }
        }

        // Paying from the customer's wallet (store credit / cashback) spends
        // it — guarded so the wallet can never go below zero.
        const walletPaid = round2(
          dto.payments
            .filter((p) => p.method === 'STORE_CREDIT')
            .reduce((sum, p) => sum + p.amount, 0),
        );
        if (walletPaid > 0 && effectiveCustomerId) {
          const { count } = await tx.customer.updateMany({
            where: {
              id: effectiveCustomerId,
              walletBalance: { gte: walletPaid },
            },
            data: { walletBalance: { decrement: walletPaid } },
          });
          if (!count) {
            throw new BadRequestException(
              "Not enough balance in the customer's wallet",
            );
          }
        }

        const manualTotal = round2(
          dto.payments.reduce((sum, p) => sum + p.amount, 0),
        );
        let giftCardApplied = 0;
        if (dto.giftCardCode) {
          const remainingAfterManual = round2(balance - manualTotal);
          if (remainingAfterManual > 0) {
            const result = await this.giftCards.debit(
              tx,
              branchId,
              dto.giftCardCode,
              remainingAfterManual,
            );
            giftCardApplied = result.amountApplied;
            await tx.giftCardRedemption.create({
              data: {
                giftCardId: result.giftCardId,
                orderId,
                amount: giftCardApplied,
              },
            });
          }
        }

        // "Rest as discount": what these payments leave unpaid is written
        // off as a discount and the bill closes.
        restDiscount = dto.restAsDiscount
          ? round2(Math.max(balance - manualTotal - giftCardApplied, 0))
          : 0;
        // Only a discount on a part-paid bill's balance, nothing paid now:
        // the balance goes down and the bill stays open.
        const discountOnly =
          balanceDiscount > 0 &&
          dto.payments.length === 0 &&
          giftCardApplied === 0 &&
          !restDiscount &&
          balance > 0 &&
          !!dto.allowPartial;
        settlement = discountOnly
          ? {
              payments: [],
              paidNow: 0,
              balanceAfter: balance,
              changeDue: 0,
              fullyPaid: false,
            }
          : settlePayments({
              balance: round2(balance - restDiscount),
              payments: dto.payments,
              giftCardApplied,
              allowPartial: dto.allowPartial && !restDiscount,
            });

        const paymentRows = settlement.payments.map((p, i) => ({
          method: p.method as never,
          amount: p.amount,
          tendered: p.tendered,
          changeGiven: p.changeGiven,
          reference: p.reference,
          createdById: userId,
          clientRequestId: i === 0 ? (dto.requestId ?? null) : null,
        }));
        if (giftCardApplied > 0) {
          paymentRows.push({
            method: 'GIFT_CARD' as never,
            amount: giftCardApplied,
            tendered: null,
            changeGiven: null,
            reference: dto.giftCardCode,
            createdById: userId,
            clientRequestId:
              paymentRows.length === 0 ? (dto.requestId ?? null) : null,
          });
        }

        // The bill's figures are fixed by the first payment, whether or not
        // it settles the bill. Later, only a discount on the balance changes them.
        const lockedFigures = locked
          ? balanceDiscount > 0
            ? {
                discountAmount: bill.discountAmount,
                taxAmount: bill.taxAmount,
                totalAmount: bill.totalDue,
                discountType: 'FIXED' as const,
                discountValue: bill.discountAmount,
              }
            : {}
          : {
              ...(effectiveCustomerId && !order.customerId
                ? { customerId: effectiveCustomerId }
                : {}),
              discountAmount: bill.discountAmount,
              discountType: entry?.type ?? null,
              discountValue: entry?.value ?? null,
              taxAmount: bill.taxAmount,
              couponCode: auto.couponCode ?? null,
              promotionName: auto.promotionName ?? null,
              discountRuleIds: auto.ruleIds ?? [],
              loyaltyPointsRedeemed: actualPointsRedeemed,
              loyaltyDiscountAmount,
              loyaltyRewardId: actualPointsRedeemed ? (rewardId ?? null) : null,
              tipAmount: bill.tipAmount,
              takeawayCharge: bill.takeawayCharge,
              totalAmount: bill.totalDue,
            };

        if (!settlement.fullyPaid) {
          await tx.order.update({
            where: { id: orderId, status: 'OPEN' },
            data: { ...lockedFigures, payments: { create: paymentRows } },
          });
          return;
        }

        // Stock moves exactly once, in this same transaction as the
        // OPEN->PAID update below (a losing concurrent checkout rolls its
        // deduction back). Shortages never block the sale; unmapped tracked
        // items are reported after commit instead of being skipped silently.
        const deduction = await this.inventory.deductForOrder(
          tx,
          branchId,
          userId,
          orderId,
          order.items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
          })),
        );
        stockSkipped = deduction.skipped;

        if (!opts.keepTable) {
          await this.releaseTableIfIdle(tx, order.tableId, orderId);
          // Paid and the table freed: the food has gone out, whether or not
          // anyone tapped the stages on the Kitchen Display.
          if (order.tableId)
            kitchenFinished = await finishKitchenTickets(tx, [orderId]);
        }

        // Loyalty on net spend (excluding tip), only once the sale is
        // actually paid: points or cashback, tier multiplier, visit / spend
        // stats and first-order / referral bonuses (see LoyaltyService).
        let loyaltyPointsEarned = 0;
        if (effectiveCustomerId) {
          const netSpend = round2(
            Math.max(
              bill.subtotal -
                bill.discountAmount -
                loyaltyDiscountAmount -
                restDiscount,
              0,
            ),
          );
          const earned = await this.loyalty.onPaid(tx, {
            branchId,
            customerId: effectiveCustomerId,
            orderId,
            kind: earnKind(order),
            netSpend,
            userId,
          });
          loyaltyPointsEarned = earned.points;
          loyaltyNote = earned;
        }

        // `status: 'OPEN'` in the where clause is the actual concurrency
        // guard: the initial status check above ran outside this
        // transaction, so two simultaneous checkout requests for the same
        // order could otherwise both pass it and both reach here, producing
        // two payment rows, a double inventory deduction and double loyalty
        // points. This update only succeeds if the row is still OPEN at
        // commit time; Prisma throws P2025 (caught below) for the loser, and
        // the whole transaction — including the gift card debit and loyalty
        // changes already applied above — rolls back with it.
        await tx.order.update({
          where: { id: orderId, status: 'OPEN' },
          data: {
            ...lockedFigures,
            ...(restDiscount > 0
              ? withRestAsDiscount(
                  {
                    subtotal: bill.subtotal,
                    discountAmount: bill.discountAmount,
                    taxAmount: bill.taxAmount,
                    totalDue: bill.totalDue,
                  },
                  restDiscount,
                )
              : {}),
            status: 'PAID',
            billedAt: new Date(),
            loyaltyPointsEarned,
            payments: { create: paymentRows },
            ...(app ? appSplitFields(bill, app) : {}),
          },
        });
        // Spain VERI*FACTU: the sale's fiscal record is written in this same transaction, so a sale
        // is never paid without it (and a failure to produce it rolls the payment back).
        await this.verifactu.recordPaidOrder(tx, orderId);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2025') {
          throw new ConflictException(
            'This order was already checked out by another request.',
          );
        }
        // Same requestId arrived twice at once: the second is a replay.
        if (err.code === 'P2002' && dto.requestId) {
          return this.checkoutResult(branchId, orderId);
        }
      }
      throw err;
    }

    const updated = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true, table: true },
    });

    const earnedNow = loyaltyNote as {
      points: number;
      cashback: number;
      bonus: number;
    } | null;
    if (
      effectiveCustomerId &&
      earnedNow &&
      (earnedNow.points || earnedNow.cashback || pointsToRedeem)
    ) {
      void this.loyalty.notify(
        branchId,
        effectiveCustomerId,
        (name, balance, programName) =>
          [
            `Hi${name ? ` ${name}` : ''} 👋`,
            earnedNow.cashback
              ? `₹${earnedNow.cashback.toFixed(2)} cashback added to your ${programName} wallet for bill #${updated.orderNumber}.`
              : `You earned ${earnedNow.points + earnedNow.bonus} points on bill #${updated.orderNumber}.`,
            `${programName} balance: ${balance} points.`,
          ].join('\n'),
      );
    }

    if (stockSkipped.length > 0) {
      this.logger.warn(
        `Order ${updated.orderNumber}: no stock deducted for ${stockSkipped
          .map((s) => `${s.name} (${s.reason})`)
          .join(', ')}`,
      );
      await this.audit.record({
        userId,
        action: 'inventory.deduction_skipped',
        entity: 'Order',
        entityId: orderId,
        metadata: { orderNumber: updated.orderNumber, items: stockSkipped },
      });
    }

    await this.audit.record({
      userId,
      action: settlement.fullyPaid
        ? 'order.paid'
        : 'order.partial_payment_recorded',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: updated.orderNumber,
        amountDue: bill.totalDue,
        paidNow: settlement.paidNow,
        balanceAfter: settlement.balanceAfter,
        ...(balanceDiscount > 0 ? { balanceDiscount } : {}),
        // Unpaid rest given as a discount to close the bill.
        ...(restDiscount > 0 ? { restAsDiscount: restDiscount } : {}),
        changeDue: settlement.changeDue,
        methods: settlement.payments.map((p) => `${p.method}:${p.amount}`),
      },
    });

    this.realtime.emitToBranch(branchId, 'order.updated', {
      id: updated.id,
      ...(settlement.fullyPaid
        ? { status: 'PAID' }
        : { balanceDue: settlement.balanceAfter }),
    });
    if (settlement.fullyPaid) {
      if (order.tableId) {
        this.realtime.emitToBranch(branchId, 'table.updated', {
          id: order.tableId,
        });
      }
      if (kitchenFinished > 0) {
        this.realtime.emitToBranch(branchId, 'kot.updated', {
          orderId: updated.id,
        });
      }
      void this.withCustomer(updated.id, {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        type: updated.type,
        total: Number(updated.totalAmount),
        tip: Number(updated.tipAmount),
        discount: Number(updated.discountAmount),
        couponCode: updated.couponCode,
        payments: updated.payments.map((p) => ({
          method: p.method,
          amount: Number(p.amount),
        })),
      }).then((data) =>
        this.webhooks.emitForBranch(branchId, 'order.paid', data),
      );
      // WhatsApp bill from F Cartel's number, if the restaurant turned it on.
      void this.wallet?.autoSendOnPaid(branchId, updated.id);
    }
    return {
      ...updated,
      settlement: {
        amountDue: round2(bill.totalDue - restDiscount),
        amountPaid: round2(paid + settlement.paidNow),
        balanceDue: settlement.balanceAfter,
        changeDue: settlement.changeDue,
        fullyPaid: settlement.fullyPaid,
      },
    };
  }

  // Current settlement state of an order, for answering a replayed request.
  private async checkoutResult(branchId: string, orderId: string) {
    const updated = await this.prisma.order.findFirstOrThrow({
      where: { id: orderId, branchId },
      include: { payments: true, table: true },
    });
    const amountPaid = round2(
      updated.payments.reduce((sum, p) => sum + Number(p.amount), 0),
    );
    const total = Number(updated.totalAmount);
    return {
      ...updated,
      settlement: {
        amountDue: total,
        amountPaid,
        balanceDue:
          updated.status === 'PAID'
            ? 0
            : Math.max(round2(total - amountPaid), 0),
        changeDue: round2(
          updated.payments.reduce(
            (sum, p) => sum + Number(p.changeGiven ?? 0),
            0,
          ),
        ),
        fullyPaid: updated.status === 'PAID',
      },
    };
  }

  async refund(
    branchId: string,
    orderId: string,
    userId: string,
    dto: RefundDto,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'PAID') {
      throw new BadRequestException('Only a paid order can be refunded');
    }

    const refund = await this.prisma.$transaction(async (tx) => {
      // Row lock: bumping the order row here (rather than only reading it)
      // holds a Postgres row lock for the rest of this transaction, so a
      // second concurrent refund request on the same order blocks here
      // until the first commits — then its own re-read of `refunds` below
      // sees the first refund and correctly recomputes what's still
      // refundable. Without this, two simultaneous refund requests could
      // both read the same pre-refund `refundable` amount and together
      // refund more than the order was ever paid for.
      await tx.order.update({
        where: { id: orderId },
        data: { updatedAt: new Date() },
      });
      const refunds = await tx.refund.findMany({ where: { orderId } });
      const alreadyRefunded = round2(
        refunds.reduce((sum, r) => sum + Number(r.amount), 0),
      );
      const refundable = round2(Number(order.totalAmount) - alreadyRefunded);
      if (dto.amount > refundable) {
        throw new BadRequestException(
          `Cannot refund ${dto.amount} — only ${refundable} remains refundable on this order`,
        );
      }

      const created = await tx.refund.create({
        data: {
          orderId,
          amount: dto.amount,
          reason: dto.reason,
          method: dto.method,
          createdById: userId,
        },
      });
      await this.verifactu.recordRefund(tx, orderId, created.id, dto.amount);

      // Money-only refunds never touch stock. Stock comes back only for the
      // units the staff member says were physically returned, capped at what
      // was sold minus what earlier refunds already returned, as compensating
      // REVERSAL movements (the original consumption rows stay untouched).
      if (dto.returnedItems?.length) {
        const items = await tx.orderItem.findMany({
          where: { orderId },
          include: { stockReturns: true },
        });
        const byId = new Map(items.map((i) => [i.id, i]));
        const lines: { menuItemId: string; quantity: number }[] = [];
        for (const ret of dto.returnedItems) {
          const item = byId.get(ret.orderItemId);
          if (!item) {
            throw new BadRequestException(
              'Returned item does not belong to this order',
            );
          }
          const alreadyReturned = item.stockReturns.reduce(
            (sum, r) => sum + r.quantity,
            0,
          );
          if (ret.quantity > item.quantity - alreadyReturned) {
            throw new BadRequestException(
              `Cannot return ${ret.quantity} x ${item.nameSnapshot} — only ${item.quantity - alreadyReturned} left to return`,
            );
          }
          await tx.orderItemStockReturn.create({
            data: {
              orderItemId: item.id,
              refundId: created.id,
              quantity: ret.quantity,
            },
          });
          item.stockReturns.push({ quantity: ret.quantity } as never);
          lines.push({ menuItemId: item.menuItemId, quantity: ret.quantity });
        }
        await this.inventory.restoreForReturn(
          tx,
          branchId,
          userId,
          orderId,
          lines,
        );
      }

      // The refunded share of the bill no longer earns points / cashback.
      if (order.customerId && Number(order.totalAmount) > 0) {
        await this.loyalty.onRefund(tx, {
          branchId,
          orderId,
          customerId: order.customerId,
          fraction: dto.amount / Number(order.totalAmount),
        });
      }

      if (dto.method === 'STORE_CREDIT' && order.customerId) {
        // Atomic increment, not read-then-write: two concurrent
        // STORE_CREDIT refunds for the same customer (from different
        // orders) could otherwise both read the same stale walletBalance
        // and one credit would be silently lost.
        await tx.customer.update({
          where: { id: order.customerId },
          data: { walletBalance: { increment: dto.amount } },
        });
      }

      return created;
    });

    this.realtime.emitToBranch(branchId, 'order.updated', { id: orderId });

    await this.audit.record({
      userId,
      action: 'order.refunded',
      entity: 'Order',
      entityId: orderId,
      metadata: {
        orderNumber: order.orderNumber,
        amount: dto.amount,
        method: dto.method,
        reason: dto.reason,
      },
    });

    return refund;
  }

  async mergeOrders(
    branchId: string,
    targetOrderId: string,
    sourceOrderId: string,
  ) {
    if (targetOrderId === sourceOrderId) {
      throw new BadRequestException('Cannot merge an order into itself');
    }
    const [target, source] = await Promise.all([
      this.prisma.order.findFirst({
        where: { id: targetOrderId, branchId },
        include: { payments: { select: { id: true } } },
      }),
      this.prisma.order.findFirst({
        where: { id: sourceOrderId, branchId },
        include: { payments: { select: { id: true } } },
      }),
    ]);
    if (!target || !source) throw new NotFoundException('Order not found');
    if (target.status !== 'OPEN' || source.status !== 'OPEN') {
      throw new BadRequestException('Both orders must be open to merge');
    }
    this.assertNoPayments(target);
    this.assertNoPayments(source);
    // A food-app order is priced and paid on its app.
    if (target.aggregatorAccountId || source.aggregatorAccountId) {
      throw new BadRequestException('Food-app orders cannot be merged');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({
        where: { orderId: sourceOrderId },
        data: { orderId: targetOrderId },
      });
      await tx.kot.updateMany({
        where: { orderId: sourceOrderId },
        data: { orderId: targetOrderId },
      });

      const items = await tx.orderItem.findMany({
        where: { orderId: targetOrderId },
      });
      const lines = items.map((item) =>
        priceLine({
          quantity: item.quantity,
          unitPriceInclusive: Number(item.lineTotal) / item.quantity,
          taxRatePercent: Number(item.taxRateSnapshot),
        }),
      );
      // Discount is intentionally not recomputed here — it's re-entered at
      // checkout time for the merged bill, same as any other order.
      const totals = computeOrderTotals(lines);

      const result = await tx.order.update({
        where: { id: targetOrderId },
        data: {
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          totalAmount: totals.subtotal,
        },
        include: { items: true },
      });

      await tx.order.update({
        where: { id: sourceOrderId },
        data: {
          status: 'CANCELLED',
          notes: `Merged into order ${target.orderNumber}`,
        },
      });

      if (source.tableId && source.tableId !== target.tableId) {
        await this.releaseTableIfIdle(tx, source.tableId, sourceOrderId);
      }

      return result;
    });

    this.realtime.emitToBranch(branchId, 'order.updated', {
      id: targetOrderId,
    });
    this.realtime.emitToBranch(branchId, 'order.updated', {
      id: sourceOrderId,
    });
    return this.getOrder(branchId, updated.id);
  }

  /**
   * A food app's prices for these items (its own price, or the normal one),
   * refusing items switched off on that app.
   */
  private async appPricing<T extends { id: string; name: string } & PricedItem>(
    branchId: string,
    accountId: string,
    items: T[],
  ) {
    const account = await this.prisma.aggregatorAccount.findFirst({
      where: { id: accountId, branchId },
    });
    if (!account) throw new BadRequestException('Unknown food app');
    if (!account.isActive)
      throw new BadRequestException(`${account.name} is switched off`);
    const rows = await this.prisma.aggregatorItemPrice.findMany({
      where: {
        aggregatorAccountId: accountId,
        menuItemId: { in: items.map((i) => i.id) },
      },
    });
    const byItem = new Map(rows.map((r) => [r.menuItemId, r]));
    const off = items.filter((i) => byItem.get(i.id)?.isAvailable === false);
    if (off.length)
      throw new BadRequestException(
        `Not on ${account.name}: ${off.map((i) => i.name).join(', ')}`,
      );
    return {
      account,
      items: items.map((i) => {
        const p = byItem.get(i.id)?.price;
        return withAppPrice(i, p == null ? null : Number(p));
      }),
    };
  }

  private buildLine(
    cartItem: CartItemDto,
    menuItemById: Map<string, Prisma.MenuItemGetPayload<Record<string, never>>>,
    modifierById: Map<string, Prisma.ModifierGetPayload<Record<string, never>>>,
    taxMode: TaxMode,
    allowCustomPortion: boolean,
  ) {
    const menuItem = menuItemById.get(cartItem.menuItemId);
    if (!menuItem) throw new BadRequestException('Menu item not found');

    // Portion decides the base price and a label baked into the name
    // snapshot, so KOTs, receipts, KDS and reports all show "(Half)" etc.
    let portionBase = Number(menuItem.price);
    let portionSuffix = '';
    const variants = itemVariants(menuItem.variants);
    if (variants.length > 0 && cartItem.portion !== 'CUSTOM') {
      // Dosa: Plain / Butter / Oil. The rate comes from the menu; a channel
      // that sends no variant (an aggregator, an old app) gets the first one.
      const wanted = cartItem.variant?.toLowerCase();
      const variant = wanted
        ? variants.find((v) => v.name.toLowerCase() === wanted)
        : variants[0];
      if (!variant) {
        throw new BadRequestException(
          `${menuItem.name} has no "${cartItem.variant}" option`,
        );
      }
      portionBase = variant.price;
      // Staff may type their own price, as for Half/Full.
      if (allowCustomPortion && cartItem.customPrice != null) {
        portionBase = cartItem.customPrice;
      }
      portionSuffix = ` (${variant.name})`;
    } else if (cartItem.variant) {
      throw new BadRequestException(`${menuItem.name} has no variants`);
    } else if (cartItem.portion === 'HALF' || cartItem.portion === 'FULL') {
      if (menuItem.halfPrice == null) {
        throw new BadRequestException(
          `${menuItem.name} has no half/full portions`,
        );
      }
      if (cartItem.portion === 'HALF') portionBase = Number(menuItem.halfPrice);
      // Staff may type their own price for Half/Full too.
      if (allowCustomPortion && cartItem.customPrice != null) {
        portionBase = cartItem.customPrice;
      }
      portionSuffix = cartItem.portion === 'HALF' ? ' (Half)' : ' (Full)';
    } else if (cartItem.portion === 'CUSTOM') {
      if (!allowCustomPortion) {
        throw new BadRequestException('Custom portions are staff-only');
      }
      if (cartItem.customPrice == null) {
        throw new BadRequestException('Custom portion needs a price');
      }
      portionBase = cartItem.customPrice;
      portionSuffix = ` (${cartItem.customLabel || 'Custom'})`;
    }

    const selectedModifiers = cartItem.modifierIds.map((id) => {
      const modifier = modifierById.get(id);
      if (!modifier) throw new BadRequestException('Modifier not found');
      return modifier;
    });

    const basePrice = portionBase;
    const modifierTotal = selectedModifiers.reduce(
      (sum, m) => sum + Number(m.priceAdjustment),
      0,
    );
    const taxRatePercent = Number(menuItem.taxRatePercent);
    // In EXCLUSIVE mode (US sales tax) menuItem.price + modifiers is the
    // pre-tax price, so it's grossed up to the inclusive amount here — the
    // one conversion point; everything past this line (priceLine, the
    // stored lineTotal/unitPriceSnapshot, receipts) works off that
    // inclusive figure exactly as the original India-only pricing did, so
    // "qty × unit price" on a receipt still reconciles to the line total.
    const unitPriceInclusive = toEffectiveInclusiveUnitPrice(
      round2(basePrice + modifierTotal),
      taxRatePercent,
      taxMode,
    );

    const priced = priceLine({
      quantity: cartItem.quantity,
      unitPriceInclusive,
      taxRatePercent,
    });

    return {
      cartItem,
      menuItem: {
        id: menuItem.id,
        name: menuItem.name + portionSuffix,
        price: unitPriceInclusive - round2(modifierTotal),
        taxRatePercent,
      },
      selectedModifiers,
      priced,
    };
  }

  // Next number for today: highest existing sequence + 1, not a row count. A
  // count collides with an existing number as soon as any earlier order of the
  // day has been deleted (orders.delete), and that surfaced as a 409 on the
  // unique (branchId, orderNumber) index.
  //
  // "Today" is the branch's business day (restaurant timezone + shift
  // timings), so numbers and tokens restart when the restaurant's day does —
  // not at UTC midnight (05:30 in India) or in the middle of a late night.
  private async nextOrderNumber(branchId: string): Promise<string> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        dayEndTime: true,
        weeklyHours: true,
        hoursOverrides: true,
        restaurant: { select: { timezone: true } },
      },
    });
    const datePart = businessDate(
      new Date(),
      branch?.restaurant.timezone ?? 'Asia/Kolkata',
      rulesFromBranch(branch ?? {}),
    ).replace(/-/g, '');
    const latest = await this.prisma.order.findFirst({
      where: { branchId, orderNumber: { startsWith: `${datePart}-` } },
      orderBy: { orderNumber: 'desc' },
      select: { orderNumber: true },
    });
    const last = latest ? Number(latest.orderNumber.split('-')[1]) : 0;
    const next = (Number.isFinite(last) ? last : 0) + 1;
    return `${datePart}-${String(next).padStart(4, '0')}`;
  }

  /**
   * Every selected modifier must belong to a group attached to that menu
   * item in this branch — otherwise a caller could price an item with some
   * other item's (or another tenant's) modifiers. For guest-facing orders
   * the group's min/max/required limits are enforced too.
   */
  private async validateModifierSelections(
    branchId: string,
    items: CartItemDto[],
    enforceLimits: boolean,
  ) {
    if (!enforceLimits && items.every((i) => i.modifierIds.length === 0))
      return;
    const links = await this.prisma.menuItemModifierGroup.findMany({
      where: {
        menuItemId: { in: [...new Set(items.map((i) => i.menuItemId))] },
        modifierGroup: { branchId, isActive: true },
      },
      include: {
        // Sold-out / removed options can't be ordered.
        modifierGroup: {
          include: {
            modifiers: { where: { isActive: true }, select: { id: true } },
          },
        },
      },
    });
    for (const item of items) {
      const groups = links
        .filter((l) => l.menuItemId === item.menuItemId)
        .map((l) => l.modifierGroup);
      const allowed = new Set(
        groups.flatMap((g) => g.modifiers.map((m) => m.id)),
      );
      if (item.modifierIds.some((id) => !allowed.has(id))) {
        throw new BadRequestException(
          'A selected option is not available for this item',
        );
      }
      if (!enforceLimits) continue;
      for (const g of groups) {
        const picked = item.modifierIds.filter((id) =>
          g.modifiers.some((m) => m.id === id),
        ).length;
        const min = g.isRequired ? Math.max(1, g.minSelect) : g.minSelect;
        if (picked < min || picked > g.maxSelect) {
          throw new BadRequestException(
            `Choose ${min === g.maxSelect ? min : `${min}–${g.maxSelect}`} option(s) for "${g.name}"`,
          );
        }
      }
    }
  }

  /** True when a scheduled order is still too far off to cook. */
  private isDeferred(scheduledFor?: Date): boolean {
    return (
      !!scheduledFor &&
      scheduledFor.getTime() > Date.now() + OrdersService.SCHEDULE_LEAD_MS
    );
  }

  private static readonly SCHEDULE_LEAD_MS = 25 * 60_000;

  /**
   * Sends scheduled orders to the kitchen once they are within the lead
   * window. Safe to call repeatedly: an order that already has tickets (or
   * is still awaiting acceptance / was rejected) is skipped.
   */
  async releaseDueScheduledOrders(): Promise<number> {
    const due = await this.prisma.order.findMany({
      where: {
        status: 'OPEN',
        acceptance: { in: ['NOT_REQUIRED', 'ACCEPTED'] },
        scheduledFor: {
          lte: new Date(Date.now() + OrdersService.SCHEDULE_LEAD_MS),
        },
        kots: { none: {} },
      },
      include: { items: true },
    });
    for (const order of due) {
      await this.prisma.$transaction((tx) =>
        this.generateKots(tx, order.id, order.branchId, order.items),
      );
      this.realtime.emitToBranch(order.branchId, 'kot.updated', {
        orderId: order.id,
      });
      try {
        await this.notifications.notifyByPermission(
          order.branchId,
          'kds.manage',
          {
            type: 'order.new',
            title: 'Scheduled order is due',
            body: `Order ${order.orderNumber} (${order.type.replace('_', ' ')})`,
            entity: 'Order',
            entityId: order.id,
          },
        );
      } catch (err) {
        this.logger.warn(
          `Failed to notify scheduled order ${order.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return due.length;
  }

  private async generateKots(
    tx: Prisma.TransactionClient,
    orderId: string,
    branchId: string,
    orderItems: { id: string; menuItemId: string }[],
    opts: { accepted?: boolean } = {},
  ) {
    const stationLookup = await tx.menuItem.findMany({
      where: { id: { in: orderItems.map((i) => i.menuItemId) } },
      select: { id: true, stationId: true, sendToKitchen: true },
    });
    const stationByMenuItem = new Map(
      stationLookup.map((m) => [m.id, m.stationId]),
    );
    // Served straight from the counter (water, soft drinks): no KOT.
    const counterOnly = new Set(
      stationLookup.filter((m) => !m.sendToKitchen).map((m) => m.id),
    );

    const itemsByStation = new Map<string | null, typeof orderItems>();
    for (const item of orderItems) {
      if (counterOnly.has(item.menuItemId)) continue;
      const stationId = stationByMenuItem.get(item.menuItemId) ?? null;
      const bucket = itemsByStation.get(stationId) ?? [];
      bucket.push(item);
      itemsByStation.set(stationId, bucket);
    }

    // Start after any KOTs this order already has — addItems() can call this
    // a second time for a later round, and ticket numbers must stay unique
    // per order for kitchen staff to tell rounds apart.
    let ticketSeq = (await tx.kot.count({ where: { orderId } })) + 1;
    if (itemsByStation.size === 0) return;
    // "KOT - 23": the branch's tickets count up through the day, from 1 each
    // morning (restaurant time).
    const branch = await tx.branch.findUnique({
      where: { id: branchId },
      select: { restaurant: { select: { timezone: true } } },
    });
    const last = await tx.kot.aggregate({
      where: {
        order: { branchId },
        createdAt: {
          gte: startOfLocalDay(new Date(), branch?.restaurant.timezone),
        },
      },
      _max: { kotNo: true },
    });
    let kotNo = (last._max.kotNo ?? 0) + 1;
    for (const [stationId, items] of itemsByStation) {
      const kot = await tx.kot.create({
        data: {
          orderId,
          stationId: stationId ?? undefined,
          ticketNumber: `${orderId.slice(-6)}-${ticketSeq++}`,
          kotNo: kotNo++,
          ...(opts.accepted
            ? { status: 'ACCEPTED' as const, acceptedAt: new Date() }
            : {}),
          items: {
            create: items.map((item) => ({
              orderItemId: item.id,
              ...(opts.accepted ? { status: 'ACCEPTED' as const } : {}),
            })),
          },
        },
      });
      this.realtime.emitToBranch(branchId, 'kot.created', {
        id: kot.id,
        stationId,
      });
    }
  }

  // Moves a kitchen ticket one step forward (NEW -> ACCEPTED -> PREPARING ->
  // READY -> SERVED). The move is checked against the shared state machine and
  // applied as a compare-and-set on the status the caller saw, so a stale
  // screen or a double tap can neither skip a step nor repeat one. Asking for
  // the status the ticket already has is a harmless no-op (no second
  // timestamp, event or notification).
  async updateKotStatus(
    branchId: string,
    kotId: string,
    status: string,
    userId?: string,
  ) {
    if (!(KOT_FORWARD_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException(
        'A ticket can only move to accepted, preparing, ready or served - use reject to decline it',
      );
    }
    const target = status as (typeof KOT_FORWARD_STATUSES)[number];
    const kot = await this.prisma.kot.findFirst({
      where: { id: kotId, order: { branchId } },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            table: { select: { assignedWaiterId: true, number: true } },
          },
        },
      },
    });
    if (!kot) throw new NotFoundException('KOT not found');
    if (kot.status === target) return kot;
    if (!canTransitionKot(kot.status, target)) {
      throw new ConflictException(
        `This ticket is ${kot.status.toLowerCase()} - it cannot move to ${target.toLowerCase()}. Refresh to see its current state.`,
      );
    }

    const now = new Date();
    const stamps: Prisma.KotUpdateManyMutationInput = {};
    if (target === 'ACCEPTED') stamps.acceptedAt = now;
    if (target === 'READY') stamps.readyAt = now;
    if (target === 'SERVED') stamps.servedAt = now;

    const updated = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.kot.updateMany({
        where: { id: kotId, status: kot.status },
        data: {
          status: target,
          ...stamps,
          ...(target === 'ACCEPTED' && userId ? { acceptedById: userId } : {}),
        },
      });
      if (moved.count === 0) {
        throw new ConflictException(
          'This ticket was just updated by someone else - refresh to see its current state',
        );
      }
      await tx.kotItem.updateMany({
        where: { kotId },
        data: { status: target },
      });
      return tx.kot.findUniqueOrThrow({ where: { id: kotId } });
    });

    this.realtime.emitToBranch(branchId, 'kot.updated', updated);
    this.realtime.emitToBranch(branchId, 'order.updated', {
      id: kot.order.id,
    });
    const marketplaceStatus = KOT_TO_AGGREGATOR_STATUS[target];
    if (marketplaceStatus) {
      void this.aggregatorStatus.push(kot.order.id, marketplaceStatus);
    }
    await this.audit.record({
      userId,
      action: 'kot.status_changed',
      entity: 'Kot',
      entityId: kotId,
      metadata: {
        orderNumber: kot.order.orderNumber,
        ticketNumber: kot.ticketNumber,
        from: kot.status,
        to: target,
      },
    });

    // Waiter assignment lives on Table (assignedWaiterId), not Order — a
    // KOT's order carries a table only for dine-in; takeaway/delivery orders
    // have no table and therefore no assigned waiter to notify, which is
    // exactly the "skip silently if not set" case.
    const assignedWaiterId = kot.order.table?.assignedWaiterId;
    if (target === 'READY' && assignedWaiterId) {
      try {
        await this.notifications.notifyUser(assignedWaiterId, branchId, {
          type: 'order.ready',
          title: 'Order ready',
          body: kot.order.table
            ? `Order ${kot.order.orderNumber} — Table ${kot.order.table.number} is ready to serve`
            : `Order ${kot.order.orderNumber} is ready to serve`,
          entity: 'Order',
          entityId: kot.order.id,
        });
      } catch (err) {
        this.logger.warn(
          `Failed to send order.ready notification for order ${kot.order.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return updated;
  }

  // The kitchen declining a ticket. It is never a silent disappearance: the
  // ticket is kept as REJECTED with who/when/why, the guest-facing order is
  // updated to match, and an audit row is written.
  //   - NEW / ACCEPTED: any kitchen user may reject.
  //   - PREPARING: food is already in progress, so the caller must confirm it
  //     explicitly and hold orders.cancel as well (checked by the controller
  //     via `mayRejectStarted`).
  //   - READY / SERVED / already withdrawn: not rejectable.
  // If this was the order's only live ticket and nothing is paid, the whole
  // order is withdrawn (source KITCHEN_REJECTED) so the table is freed and the
  // order stops showing as open. If other rounds are still live, only this
  // ticket's lines come off the bill.
  async rejectKot(
    branchId: string,
    kotId: string,
    userId: string,
    input: {
      reason?: string;
      confirmStarted?: boolean;
      mayRejectStarted: boolean;
    },
  ) {
    const reason = input.reason?.trim() || null;
    const kot = await this.prisma.kot.findFirst({
      where: { id: kotId, order: { branchId } },
      include: {
        items: { include: { orderItem: true } },
        order: { include: { kots: true, payments: true } },
      },
    });
    if (!kot) throw new NotFoundException('KOT not found');
    const current = kot.status;
    if (current === 'REJECTED') return kot;
    if (!canTransitionKot(current, 'REJECTED')) {
      throw new ConflictException(
        `This ticket is ${current.toLowerCase()} - it can no longer be rejected`,
      );
    }
    const started = (KOT_STARTED_STATUSES as readonly string[]).includes(
      current,
    );
    if (started) {
      if (!input.mayRejectStarted) {
        throw new ForbiddenException(
          'The kitchen has already started this ticket - only a manager can reject it',
        );
      }
      if (!input.confirmStarted) {
        throw new ConflictException({
          statusCode: 409,
          code: 'KITCHEN_STARTED',
          message:
            'This ticket is already being prepared. Confirm to reject it anyway - the food in progress will be wasted.',
        });
      }
    }
    const order = kot.order;
    if (order.status !== 'OPEN') {
      throw new ConflictException('This order is no longer open');
    }
    if (order.payments.length > 0) {
      throw new BadRequestException(
        'This order already has a payment - refund it instead of rejecting a ticket',
      );
    }

    const otherLive = order.kots.some(
      (k) => k.id !== kotId && !['CANCELLED', 'REJECTED'].includes(k.status),
    );
    const lineIds = kot.items.map((i) => i.orderItemId);
    const rejectedLines = kot.items.map((i) => ({
      item: i.orderItem.nameSnapshot,
      quantity: i.orderItem.quantity,
      lineTotal: i.orderItem.lineTotal.toString(),
    }));

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.kot.updateMany({
        where: { id: kotId, status: kot.status },
        data: {
          status: 'REJECTED',
          rejectedAt: new Date(),
          rejectedById: userId,
          rejectReason: reason,
        },
      });
      if (moved.count === 0) {
        throw new ConflictException(
          'This ticket was just updated by someone else - refresh to see its current state',
        );
      }
      await tx.kotItem.updateMany({
        where: { kotId },
        data: { status: 'CANCELLED' },
      });

      if (!otherLive) {
        const flipped = await tx.order.updateMany({
          where: { id: order.id, status: 'OPEN' },
          data: {
            status: 'CANCELLED',
            cancelReason: reason,
            cancelledAt: new Date(),
            cancelledById: userId,
            cancelSource: 'KITCHEN_REJECTED',
          },
        });
        if (flipped.count === 0) {
          throw new ConflictException(
            'This order was just paid or changed - refresh and check it',
          );
        }
        await this.releaseTableIfIdle(tx, order.tableId, order.id);
        return;
      }

      // Another round is still being worked: take only this ticket's lines
      // off the bill so the guest is not charged for what was refused. Its
      // KotItem rows are removed with the lines, so the rejected lines are
      // preserved in the audit snapshot below.
      if (lineIds.length > 0) {
        await tx.orderItem.deleteMany({ where: { id: { in: lineIds } } });
        await this.recomputeTotals(tx, order.id);
      }
    });

    this.realtime.emitToBranch(branchId, 'kot.updated', {
      id: kotId,
      orderId: order.id,
      status: 'REJECTED',
    });
    this.emitOrderWithdrawn(
      branchId,
      order.id,
      otherLive ? null : order.tableId,
    );
    if (otherLive) {
      this.realtime.emitToBranch(branchId, 'order.updated', { id: order.id });
    }
    await this.audit.record({
      userId,
      action: 'kot.rejected',
      entity: 'Kot',
      entityId: kotId,
      metadata: {
        orderNumber: order.orderNumber,
        ticketNumber: kot.ticketNumber,
        from: current,
        reason,
        wholeOrderCancelled: !otherLive,
        kitchenStarted: started,
        lines: rejectedLines,
      },
    });

    try {
      await this.notifications.notifyByPermission(branchId, 'orders.create', {
        type: 'order.rejected',
        title: 'Kitchen rejected a ticket',
        body: `Order ${order.orderNumber}: ${reason}`,
        entity: 'Order',
        entityId: order.id,
      });
    } catch (err) {
      this.logger.warn(
        `Failed to notify staff of rejected ticket ${kotId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return this.prisma.kot.findUniqueOrThrow({ where: { id: kotId } });
  }

  async setKotPriority(branchId: string, kotId: string, isPriority: boolean) {
    const kot = await this.prisma.kot.findFirst({
      where: { id: kotId, order: { branchId } },
    });
    if (!kot) throw new NotFoundException('KOT not found');

    const updated = await this.prisma.kot.update({
      where: { id: kotId },
      data: { isPriority },
    });
    this.realtime.emitToBranch(branchId, 'kot.updated', updated);
    return updated;
  }
}

/** Midnight today in the given IANA time zone (the restaurant's), as an instant. */
export function startOfLocalDay(now: Date, timeZone = 'Asia/Kolkata'): Date {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  } catch {
    return startOfLocalDay(now, 'Asia/Kolkata');
  }
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? 0);
  const sinceMidnight =
    ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000 +
    now.getMilliseconds();
  return new Date(now.getTime() - sinceMidnight);
}

/** Changing a settled bill is for the owner / administrator only. */
function assertOwner(actor: SessionUser, what: string) {
  if (!['OWNER', 'ADMINISTRATOR'].includes(actor.roleName)) {
    throw new ForbiddenException(
      `Only the owner or an administrator can ${what}`,
    );
  }
}
