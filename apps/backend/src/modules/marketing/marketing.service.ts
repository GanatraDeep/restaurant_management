import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CampaignDto,
  CouponDto,
  DiscountRuleDto,
  PromotionDto,
} from '@nodedr-restaurant/types';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { localMinuteAndDay } from '../../common/time';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  discountAmount,
  evaluateCoupon,
  fromMinutes,
  promotionActive,
  round2,
  toMinutes,
} from './discounts';
import {
  combineDiscounts,
  describeRule,
  evaluateRule,
  type Candidate,
  type DiscountRuleInput,
  type RuleContext,
  type RuleLine,
} from './discount-rules';
import { tierFor } from '../loyalty/loyalty-rules';

export interface CheckoutDiscount {
  amount: number;
  couponId?: string;
  couponCode?: string;
  /** Names of the automatic offers on the bill ("Happy hour + Gold perk"). */
  promotionName?: string;
  /** Discount-engine rules applied (usage is counted at checkout). */
  ruleIds?: string[];
  /** Each discount on the bill and its amount, for the cashier. */
  breakdown?: { label: string; amount: number }[];
}

/** What the discount engine needs to know about the bill. */
export interface CheckoutContext {
  lines: { menuItemId: string | null; quantity: number; lineTotal: number }[];
  orderType: string;
  fromStorefront?: boolean;
  customerId?: string | null;
}

type RuleRow = Prisma.DiscountRuleGetPayload<object>;

const ruleInput = (r: RuleRow): DiscountRuleInput => ({
  ...r,
  value: Number(r.value),
  maxDiscount: r.maxDiscount == null ? null : Number(r.maxDiscount),
  minOrderAmount: Number(r.minOrderAmount),
});

const asDate = (s?: string) => (s ? new Date(s) : null);

@Injectable()
export class MarketingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: BranchTimeService,
    private readonly email: EmailService,
    private readonly webhooks: WebhooksService,
  ) {}

  // --- Coupons -------------------------------------------------------------

  listCoupons(branchId: string) {
    return this.prisma.coupon.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCoupon(branchId: string, dto: CouponDto) {
    const code = dto.code.toUpperCase();
    const clash = await this.prisma.coupon.findUnique({
      where: { branchId_code: { branchId, code } },
    });
    if (clash) throw new BadRequestException('That coupon code already exists');
    return this.prisma.coupon.create({
      data: {
        branchId,
        code,
        kind: dto.kind,
        value: dto.value,
        minOrderAmount: dto.minOrderAmount,
        maxDiscount: dto.maxDiscount,
        validFrom: asDate(dto.validFrom),
        validUntil: asDate(dto.validUntil),
        usageLimit: dto.usageLimit,
        isActive: dto.isActive,
      },
    });
  }

  async setCouponActive(branchId: string, id: string, isActive: boolean) {
    await this.getCoupon(branchId, id);
    return this.prisma.coupon.update({ where: { id }, data: { isActive } });
  }

  async deleteCoupon(branchId: string, id: string) {
    await this.getCoupon(branchId, id);
    await this.prisma.coupon.delete({ where: { id } });
    return { ok: true };
  }

  private async getCoupon(branchId: string, id: string) {
    const c = await this.prisma.coupon.findFirst({ where: { id, branchId } });
    if (!c) throw new NotFoundException('Coupon not found');
    return c;
  }

  // --- Promotions (happy hour) --------------------------------------------

  async listPromotions(branchId: string) {
    const rows = await this.prisma.promotion.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((p) => ({
      ...p,
      startTime: fromMinutes(p.startMinute),
      endTime: fromMinutes(p.endMinute),
    }));
  }

  createPromotion(branchId: string, dto: PromotionDto) {
    return this.prisma.promotion.create({
      data: {
        branchId,
        name: dto.name,
        kind: dto.kind,
        value: dto.value,
        daysOfWeek: [...new Set(dto.daysOfWeek)].sort(),
        startMinute: toMinutes(dto.startTime),
        endMinute: toMinutes(dto.endTime),
        isActive: dto.isActive,
      },
    });
  }

  async setPromotionActive(branchId: string, id: string, isActive: boolean) {
    const p = await this.prisma.promotion.findFirst({
      where: { id, branchId },
    });
    if (!p) throw new NotFoundException('Promotion not found');
    return this.prisma.promotion.update({ where: { id }, data: { isActive } });
  }

  async deletePromotion(branchId: string, id: string) {
    const p = await this.prisma.promotion.findFirst({
      where: { id, branchId },
    });
    if (!p) throw new NotFoundException('Promotion not found');
    await this.prisma.promotion.delete({ where: { id } });
    return { ok: true };
  }

  // --- Discount engine rules ----------------------------------------------

  async listRules(branchId: string) {
    const rows = await this.prisma.discountRule.findMany({
      where: { branchId },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => this.ruleView(r));
  }

  private ruleView(r: RuleRow) {
    return {
      ...ruleInput(r),
      description: r.description,
      showOnStore: r.showOnStore,
      createdAt: r.createdAt,
      startTime: r.startMinute == null ? null : fromMinutes(r.startMinute),
      endTime: r.endMinute == null ? null : fromMinutes(r.endMinute),
    };
  }

  async ruleOptions(branchId: string) {
    const [categories, items, tiers, rules] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where: { branchId },
        select: { id: true, name: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.menuItem.findMany({
        where: { branchId },
        select: { id: true, name: true, categoryId: true, price: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.loyaltyTier.findMany({
        where: { branchId },
        select: { id: true, name: true },
        orderBy: [{ sortOrder: 'asc' }, { minSpend: 'asc' }],
      }),
      this.prisma.discountRule.findMany({
        where: { branchId },
        select: { customerIds: true },
      }),
    ]);
    const customerIds = [...new Set(rules.flatMap((r) => r.customerIds))];
    const customers = customerIds.length
      ? await this.prisma.customer.findMany({
          where: { branchId, id: { in: customerIds } },
          select: { id: true, name: true, phone: true },
        })
      : [];
    return {
      categories,
      items: items.map((i) => ({ ...i, price: Number(i.price) })),
      tiers,
      customers,
    };
  }

  async saveRule(branchId: string, id: string | null, dto: DiscountRuleDto) {
    const code = dto.trigger === 'CODE' ? dto.code!.trim().toUpperCase() : null;
    if (code) {
      const [coupon, rule] = await Promise.all([
        this.prisma.coupon.findUnique({
          where: { branchId_code: { branchId, code } },
        }),
        this.prisma.discountRule.findFirst({
          where: {
            branchId,
            code,
            trigger: 'CODE',
            NOT: id ? { id } : undefined,
          },
        }),
      ]);
      if (coupon || rule)
        throw new BadRequestException(
          'That code is already used by another offer',
        );
    }
    // Only keep ids that belong to this branch.
    const [cats, items, tiers, customers] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where: { branchId, id: { in: dto.categoryIds } },
        select: { id: true },
      }),
      this.prisma.menuItem.findMany({
        where: {
          branchId,
          id: { in: [...dto.menuItemIds, ...dto.excludeMenuItemIds] },
        },
        select: { id: true },
      }),
      this.prisma.loyaltyTier.findMany({
        where: { branchId, id: { in: dto.tierIds } },
        select: { id: true },
      }),
      this.prisma.customer.findMany({
        where: { branchId, id: { in: dto.customerIds } },
        select: { id: true },
      }),
    ]);
    const has = (rows: { id: string }[]) => {
      const set = new Set(rows.map((r) => r.id));
      return (ids: string[]) => [...new Set(ids)].filter((i) => set.has(i));
    };
    const itemOk = has(items);
    const data = {
      name: dto.name,
      description: dto.description || null,
      isActive: dto.isActive,
      trigger: dto.trigger,
      code,
      kind: dto.kind,
      value: dto.value,
      maxDiscount: dto.kind === 'BUY_X_GET_Y' ? null : dto.maxDiscount,
      buyQty: dto.kind === 'BUY_X_GET_Y' ? dto.buyQty : null,
      getQty: dto.kind === 'BUY_X_GET_Y' ? dto.getQty : null,
      scope: dto.scope,
      categoryIds: dto.scope === 'CATEGORIES' ? has(cats)(dto.categoryIds) : [],
      menuItemIds: dto.scope === 'ITEMS' ? itemOk(dto.menuItemIds) : [],
      excludeMenuItemIds: itemOk(dto.excludeMenuItemIds),
      audience: dto.audience,
      tierIds: dto.audience === 'TIERS' ? has(tiers)(dto.tierIds) : [],
      customerIds:
        dto.audience === 'CUSTOMERS' ? has(customers)(dto.customerIds) : [],
      orderSources: [...new Set(dto.orderSources)],
      validFrom: dto.validFrom ? new Date(dto.validFrom) : null,
      validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
      daysOfWeek: [...new Set(dto.daysOfWeek)].sort(),
      startMinute: dto.startTime ? toMinutes(dto.startTime) : null,
      endMinute: dto.endTime ? toMinutes(dto.endTime) : null,
      minOrderAmount: dto.minOrderAmount,
      usageLimit: dto.usageLimit,
      perCustomerLimit: dto.perCustomerLimit,
      stackable: dto.stackable,
      showOnStore: dto.showOnStore,
    };
    if (data.scope === 'CATEGORIES' && !data.categoryIds.length)
      throw new BadRequestException('Pick at least one category');
    if (data.scope === 'ITEMS' && !data.menuItemIds.length)
      throw new BadRequestException('Pick at least one item');
    if (id) {
      await this.getRule(branchId, id);
      return this.ruleView(
        await this.prisma.discountRule.update({ where: { id }, data }),
      );
    }
    return this.ruleView(
      await this.prisma.discountRule.create({ data: { branchId, ...data } }),
    );
  }

  async setRuleActive(branchId: string, id: string, isActive: boolean) {
    await this.getRule(branchId, id);
    return this.ruleView(
      await this.prisma.discountRule.update({
        where: { id },
        data: { isActive },
      }),
    );
  }

  async deleteRule(branchId: string, id: string) {
    await this.getRule(branchId, id);
    await this.prisma.discountRule.delete({ where: { id } });
    return { ok: true };
  }

  private async getRule(branchId: string, id: string) {
    const r = await this.prisma.discountRule.findFirst({
      where: { id, branchId },
    });
    if (!r) throw new NotFoundException('Offer not found');
    return r;
  }

  /** Automatic offers worth advertising on the storefront, as text. */
  async storeOffers(branchIds: string[], now = new Date()) {
    const rules = await this.prisma.discountRule.findMany({
      where: {
        branchId: { in: branchIds },
        isActive: true,
        showOnStore: true,
        AND: [
          { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
          { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    const live = rules.filter(
      (r) =>
        (r.usageLimit == null || r.usedCount < r.usageLimit) &&
        (!r.orderSources.length ||
          r.orderSources.some((s) =>
            ['STOREFRONT', 'DELIVERY', 'TAKEAWAY'].includes(s),
          )) &&
        r.audience !== 'CUSTOMERS',
    );
    const catIds = [...new Set(live.flatMap((r) => r.categoryIds))];
    const itemIds = [...new Set(live.flatMap((r) => r.menuItemIds))];
    const [cats, items] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where: { id: { in: catIds } },
        select: { id: true, name: true },
      }),
      this.prisma.menuItem.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, name: true },
      }),
    ]);
    const nameOf = new Map([...cats, ...items].map((x) => [x.id, x.name]));
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return live.map((r) => {
      const ids =
        r.scope === 'CATEGORIES'
          ? r.categoryIds
          : r.scope === 'ITEMS'
            ? r.menuItemIds
            : [];
      const names = ids.map((i) => nameOf.get(i)).filter(Boolean) as string[];
      const on = names.length
        ? `on ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3}` : ''}`
        : '';
      const when = [
        r.daysOfWeek.length && r.daysOfWeek.length < 7
          ? r.daysOfWeek.join() === '0,6'
            ? 'Weekends'
            : r.daysOfWeek.join() === '1,2,3,4,5'
              ? 'Weekdays'
              : r.daysOfWeek.map((d) => days[d]).join(', ')
          : '',
        r.startMinute != null && r.endMinute != null
          ? `${fromMinutes(r.startMinute)}–${fromMinutes(r.endMinute)}`
          : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const who =
        r.audience === 'NEW_CUSTOMERS'
          ? 'First order'
          : r.audience === 'RETURNING'
            ? 'Returning customers'
            : r.audience === 'MEMBERS'
              ? 'Signed-in customers'
              : r.audience === 'TIERS'
                ? 'Loyalty members'
                : '';
      return {
        code: r.trigger === 'CODE' ? r.code! : '',
        text: describeRule(ruleInput(r), on),
        note: [who, when].filter(Boolean).join(' · ') || null,
        branchId: r.branchId,
      };
    });
  }

  /** Counts one use of each rule, refusing once a limit has just been hit. */
  async redeemRules(tx: Prisma.TransactionClient, ruleIds: string[]) {
    for (const id of ruleIds) {
      const updated = await tx.$executeRaw`
        UPDATE "discount_rules" SET "usedCount" = "usedCount" + 1
        WHERE "id" = ${id}
          AND "isActive" = true
          AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
      if (updated === 0)
        throw new ConflictException(
          'An offer on this bill has just been fully used',
        );
    }
  }

  // --- Checkout integration -----------------------------------------------

  /**
   * The discount for a bill. Every candidate is worked out: happy-hour
   * promotions, a typed coupon or offer code, and the discount-engine rules
   * (scoped to categories / items, audiences, order types, times). The best
   * single one applies, plus any stackable rules on top, never more than the
   * bill. A bad code is an error the cashier should see, not silently ignored.
   * Without a context the bill counts as one line with no items, so only
   * whole-bill rules can apply.
   */
  async resolveCheckoutDiscount(
    branchId: string,
    subtotal: number,
    couponCode: string | undefined,
    now = new Date(),
    context?: CheckoutContext,
  ): Promise<CheckoutDiscount> {
    const candidates: (Candidate & { couponId?: string; code?: string })[] = [];

    const tz = await this.time.tzForBranch(branchId);
    const { day, minute } = localMinuteAndDay(now, tz);

    const [promos, rules] = await Promise.all([
      this.prisma.promotion.findMany({ where: { branchId, isActive: true } }),
      this.prisma.discountRule.findMany({
        where: { branchId, isActive: true },
      }),
    ]);
    const code = couponCode?.trim().toUpperCase() || null;
    const ctx = await this.ruleContext(
      branchId,
      subtotal,
      now,
      day,
      minute,
      context,
      rules,
    );

    if (code) {
      const coupon = await this.prisma.coupon.findUnique({
        where: { branchId_code: { branchId, code } },
      });
      const codeRule = coupon
        ? null
        : rules.find((r) => r.trigger === 'CODE' && r.code === code);
      if (coupon) {
        const result = evaluateCoupon(
          {
            kind: coupon.kind,
            value: Number(coupon.value),
            minOrderAmount: Number(coupon.minOrderAmount),
            maxDiscount:
              coupon.maxDiscount == null ? null : Number(coupon.maxDiscount),
            validFrom: coupon.validFrom,
            validUntil: coupon.validUntil,
            usageLimit: coupon.usageLimit,
            usedCount: coupon.usedCount,
            isActive: coupon.isActive,
          },
          subtotal,
          now,
        );
        if (!result.ok) throw new BadRequestException(result.reason);
        candidates.push({
          amount: result.amount,
          label: coupon.code,
          stackable: false,
          couponId: coupon.id,
          code: coupon.code,
        });
      } else if (codeRule) {
        const result = evaluateRule(ruleInput(codeRule), ctx);
        if (!result.ok) throw new BadRequestException(result.reason);
        candidates.push({
          amount: result.amount,
          label: codeRule.name,
          stackable: codeRule.stackable,
          ruleId: codeRule.id,
          code: codeRule.code!,
        });
      } else {
        throw new BadRequestException('That coupon code is not valid');
      }
    }

    for (const p of promos) {
      if (!promotionActive({ ...p, value: Number(p.value) }, day, minute))
        continue;
      const amount = discountAmount(p.kind, Number(p.value), subtotal);
      if (amount > 0)
        candidates.push({ amount, label: p.name, stackable: false });
    }
    for (const r of rules) {
      if (r.trigger !== 'AUTOMATIC') continue;
      const result = evaluateRule(ruleInput(r), ctx);
      if (result.ok)
        candidates.push({
          amount: result.amount,
          label: r.name,
          stackable: r.stackable,
          ruleId: r.id,
        });
    }

    const { applied, amount } = combineDiscounts(candidates, subtotal);
    const picked = applied.map((a) =>
      candidates.find((c) => c.label === a.label && c.ruleId === a.ruleId)!,
    );
    const withCode = picked.find((c) => c.code);
    const autos = applied.filter((a, i) => !picked[i].code);
    return {
      amount: round2(amount),
      ...(withCode?.couponId ? { couponId: withCode.couponId } : {}),
      ...(withCode ? { couponCode: withCode.code } : {}),
      ...(autos.length
        ? { promotionName: autos.map((a) => a.label).join(' + ') }
        : {}),
      ruleIds: picked.filter((c) => c.ruleId).map((c) => c.ruleId!),
      breakdown: applied.map((a) => ({ label: a.label, amount: a.amount })),
    };
  }

  /** Lines with categories, order source and the customer, for rule checks. */
  private async ruleContext(
    branchId: string,
    subtotal: number,
    now: Date,
    day: number,
    minute: number,
    context: CheckoutContext | undefined,
    rules: RuleRow[],
  ): Promise<RuleContext> {
    const base = { subtotal, now, day, minute };
    if (!context)
      return {
        ...base,
        lines: [
          {
            menuItemId: null,
            categoryId: null,
            quantity: 1,
            lineTotal: subtotal,
          },
        ],
        sources: [],
        customer: null,
      };
    const itemIds = [
      ...new Set(context.lines.map((l) => l.menuItemId).filter(Boolean)),
    ] as string[];
    const needsCats = rules.some((r) => r.scope === 'CATEGORIES');
    const cats =
      needsCats && itemIds.length
        ? await this.prisma.menuItem.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, categoryId: true },
          })
        : [];
    const catOf = new Map(cats.map((c) => [c.id, c.categoryId]));
    const lines: RuleLine[] = context.lines.map((l) => ({
      ...l,
      categoryId: l.menuItemId ? (catOf.get(l.menuItemId) ?? null) : null,
    }));

    let customer: RuleContext['customer'] = null;
    if (context.customerId) {
      const c = await this.prisma.customer.findFirst({
        where: { id: context.customerId, branchId },
        select: { id: true, visitCount: true, lifetimeSpend: true },
      });
      if (c) {
        const needsTier = rules.some((r) => r.audience === 'TIERS');
        const tiers = needsTier
          ? await this.prisma.loyaltyTier.findMany({ where: { branchId } })
          : [];
        const tier = tierFor(
          tiers.map((t) => ({
            ...t,
            minSpend: Number(t.minSpend),
            earnMultiplier: Number(t.earnMultiplier),
          })),
          { lifetimeSpend: Number(c.lifetimeSpend), visitCount: c.visitCount },
        );
        const limited = rules
          .filter((r) => r.perCustomerLimit != null)
          .map((r) => r.id);
        const past = limited.length
          ? await this.prisma.order.findMany({
              where: {
                branchId,
                customerId: c.id,
                status: 'PAID',
                discountRuleIds: { hasSome: limited },
              },
              select: { discountRuleIds: true },
            })
          : [];
        customer = {
          id: c.id,
          visits: c.visitCount,
          tierId: tier?.id ?? null,
          usesOf: (ruleId) =>
            past.filter((o) => o.discountRuleIds.includes(ruleId)).length,
        };
      }
    }
    return {
      ...base,
      lines,
      sources: [
        context.orderType,
        ...(context.fromStorefront ? ['STOREFRONT'] : []),
      ],
      customer,
    };
  }

  /** Counts one use, atomically refusing once the limit is reached. */
  async redeemCoupon(tx: Prisma.TransactionClient, couponId: string) {
    const updated = await tx.$executeRaw`
      UPDATE "coupons" SET "usedCount" = "usedCount" + 1
      WHERE "id" = ${couponId}
        AND "isActive" = true
        AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
    if (updated === 0)
      throw new ConflictException('This coupon has just been fully used');
  }

  // --- Campaigns -----------------------------------------------------------

  listCampaigns(branchId: string) {
    return this.prisma.campaign.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
    });
  }

  createCampaign(branchId: string, dto: CampaignDto) {
    return this.prisma.campaign.create({ data: { branchId, ...dto } });
  }

  async deleteCampaign(branchId: string, id: string) {
    const c = await this.prisma.campaign.findFirst({ where: { id, branchId } });
    if (!c) throw new NotFoundException('Campaign not found');
    await this.prisma.campaign.delete({ where: { id } });
    return { ok: true };
  }

  /** Customers a campaign would reach, with the contact detail its channel needs. */
  async audience(branchId: string, campaignId: string) {
    const c = await this.prisma.campaign.findFirst({
      where: { id: campaignId, branchId },
    });
    if (!c) throw new NotFoundException('Campaign not found');
    const tz = await this.time.tzForBranch(branchId);
    const customers = await this.prisma.customer.findMany({
      where: {
        branchId,
        marketingOptOut: false,
        ...(c.channel === 'EMAIL'
          ? { email: { not: null } }
          : { phone: { not: null } }),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        birthday: true,
        orders: {
          where: { status: 'PAID' },
          select: { billedAt: true },
          orderBy: { billedAt: 'desc' },
        },
      },
    });
    const now = new Date();
    const month = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        month: 'numeric',
      }).format(now),
    );
    const cutoff = now.getTime() - 60 * 86_400_000;
    const picked = customers.filter((cu) => {
      if (c.segment === 'ALL') return true;
      if (c.segment === 'LOYAL') return cu.orders.length >= 5;
      if (c.segment === 'LAPSED') {
        const last = cu.orders[0]?.billedAt?.getTime();
        return last != null && last < cutoff;
      }
      return cu.birthday != null && cu.birthday.getUTCMonth() + 1 === month;
    });
    return {
      campaign: c,
      recipients: picked.map((cu) => ({
        name: cu.name ?? '',
        contact: (c.channel === 'EMAIL' ? cu.email : cu.phone) ?? '',
      })),
    };
  }

  /**
   * Sends a campaign. Email goes out through the operator's SMTP server. SMS
   * and WhatsApp need a provider, so each message is handed to the
   * restaurant's webhook (`campaign.message`) for an automation service to
   * deliver. A campaign can be sent once an hour, so a double-click or a
   * retry loop cannot spam customers.
   */
  async send(branchId: string, campaignId: string) {
    const { campaign, recipients } = await this.audience(branchId, campaignId);
    if (
      campaign.lastSentAt &&
      Date.now() - campaign.lastSentAt.getTime() < 3600_000
    )
      throw new BadRequestException(
        'This campaign was sent less than an hour ago',
      );
    if (recipients.length === 0)
      throw new BadRequestException('No customers match this campaign yet');
    if (recipients.length > 500)
      throw new BadRequestException(
        'A campaign can reach at most 500 customers at once — narrow the audience',
      );

    // Reserve the send slot first (atomic), so two simultaneous clicks
    // cannot both pass the check above and send twice.
    const reserved = await this.prisma.campaign.updateMany({
      where: {
        id: campaign.id,
        OR: [
          { lastSentAt: null },
          { lastSentAt: { lt: new Date(Date.now() - 3600_000) } },
        ],
      },
      data: { lastSentAt: new Date(), lastSentCount: 0 },
    });
    if (reserved.count === 0)
      throw new BadRequestException('This campaign is already being sent');

    let result: { sent: number; failed: number };
    if (campaign.channel === 'EMAIL') {
      if (!this.email.isConfigured())
        throw await this.releaseAndFail(
          campaign.id,
          'Email is not set up on this server (SMTP_URL / SMTP_FROM)',
        );
      const restaurant = await this.prisma.branch.findUnique({
        where: { id: branchId },
        select: { restaurant: { select: { name: true } } },
      });
      const footer = `\n\n—\nYou are receiving this because you are a customer of ${restaurant?.restaurant.name ?? 'our restaurant'}. Reply to this email to stop receiving offers.`;
      result = await this.email.sendEach(
        recipients.map((r) => ({
          to: r.contact,
          subject: campaign.name,
          text: campaign.message + footer,
        })),
      );
    } else {
      const hasHook = await this.webhooks.hasSubscriber(
        branchId,
        'campaign.message',
      );
      if (!hasHook)
        throw await this.releaseAndFail(
          campaign.id,
          `Sending ${campaign.channel === 'SMS' ? 'SMS' : 'WhatsApp'} needs a webhook subscribed to "campaign.message" (Settings > Webhooks) connected to your messaging service`,
        );
      for (const r of recipients) {
        await this.webhooks.emitForBranch(branchId, 'campaign.message', {
          campaignId: campaign.id,
          channel: campaign.channel,
          to: r.contact,
          name: r.name,
          message: campaign.message,
        });
      }
      result = { sent: recipients.length, failed: 0 };
    }
    await this.prisma.campaign.update({
      where: { id: campaign.id },
      data: { lastSentCount: result.sent },
    });
    return result;
  }

  private async releaseAndFail(campaignId: string, message: string) {
    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { lastSentAt: null, lastSentCount: null },
    });
    return new BadRequestException(message);
  }
}
