import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  AdminUpdateSubscriptionDto,
  PlatformSettingsDto,
  SubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
  VerifyRazorpayPaymentDto,
} from '@nodedr-restaurant/types';
import type { Prisma } from '@prisma/client';
import { notifySuperAdmins } from '../../common/notify-super-admins';
import { storefrontTerms, termChoices, termEnd } from './storefront-pricing';
import { NotificationsService } from '../../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  accessEndsAt,
  INTERVAL_MONTHS,
  addDays,
  effectiveStatus,
  hasAccess,
  nextPeriod,
} from './access';
import {
  createRazorpayOrder,
  type RazorpayOrder,
  razorpayConfig,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from './razorpay';

const ACCESS_CACHE_MS = 30_000;

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  // restaurantId -> { allowed, at } — the subscription gate runs on every
  // authenticated request, so cache its answer briefly.
  private readonly accessCache = new Map<
    string,
    { allowed: boolean; at: number }
  >();
  private requireCache: { value: boolean; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── Access gate ─────────────────────────────────────────────────────────

  private async requireSubscription(): Promise<boolean> {
    if (
      this.requireCache &&
      Date.now() - this.requireCache.at < ACCESS_CACHE_MS
    ) {
      return this.requireCache.value;
    }
    const settings = await this.prisma.platformSettings.findUnique({
      where: { id: 'default' },
    });
    const value = settings?.requireSubscription ?? false;
    this.requireCache = { value, at: Date.now() };
    return value;
  }

  async restaurantHasAccess(restaurantId: string): Promise<boolean> {
    if (!(await this.requireSubscription())) return true;
    const cached = this.accessCache.get(restaurantId);
    if (cached && Date.now() - cached.at < ACCESS_CACHE_MS)
      return cached.allowed;
    const sub = await this.prisma.restaurantSubscription.findUnique({
      where: { restaurantId },
    });
    const allowed = hasAccess(sub, new Date());
    this.accessCache.set(restaurantId, { allowed, at: Date.now() });
    return allowed;
  }

  private invalidate(restaurantId?: string) {
    if (restaurantId) this.accessCache.delete(restaurantId);
    else this.accessCache.clear();
  }

  // ─── Restaurant-facing ───────────────────────────────────────────────────

  listActivePlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { priceMinor: 'asc' }],
    });
  }

  async status(restaurantId: string) {
    const now = new Date();
    const [required, sub, request] = await Promise.all([
      this.requireSubscription(),
      this.prisma.restaurantSubscription.findUnique({
        where: { restaurantId },
        include: { plan: true },
      }),
      this.openRequest(restaurantId),
    ]);
    const ends = accessEndsAt(sub, now);
    return {
      required,
      hasAccess: !required || ends !== undefined,
      status: effectiveStatus(sub, now),
      plan: sub?.plan ?? null,
      trialEndsAt: sub?.trialEndsAt ?? null,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
      accessEndsAt: ends ?? null,
      trialUsed: sub?.trialUsed ?? false,
      // Extra branches charged on top of each monthly period (MONTHLY branch mode).
      branchAddOnMonthlyMinor: await this.branchAddOnMinor(
        restaurantId,
        'MONTHLY',
      ),
      razorpayKeyId: razorpayConfig()?.keyId ?? null,
      planRequest: request
        ? {
            id: request.id,
            planId: request.planId,
            planName: request.plan?.name ?? null,
            createdAt: request.createdAt,
          }
        : null,
    };
  }

  private openRequest(restaurantId: string) {
    return this.prisma.planRequest.findFirst({
      where: { restaurantId, status: 'OPEN' },
      include: { plan: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** The restaurant got a plan another way (trial, payment, admin) — close its request. */
  private async resolveRequests(restaurantId: string) {
    await this.prisma.planRequest.updateMany({
      where: { restaurantId, status: 'OPEN' },
      data: { status: 'DONE', resolvedAt: new Date() },
    });
  }

  /**
   * "Contact us to subscribe": records which paid plan the restaurant wants
   * and alerts super admins, who activate it by hand once paid directly.
   * Re-requesting replaces the open request rather than piling up.
   */
  async requestPlan(
    restaurantId: string,
    userId: string,
    dto: { planId: string; message?: string },
  ) {
    const plan = await this.activePlan(dto.planId);
    const existing = await this.openRequest(restaurantId);
    const data = {
      planId: plan.id,
      requestedById: userId,
      message: dto.message || null,
    };
    if (existing) {
      await this.prisma.planRequest.update({
        where: { id: existing.id },
        data,
      });
    } else {
      await this.prisma.planRequest.create({ data: { restaurantId, ...data } });
    }
    const [restaurant, owner] = await Promise.all([
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        select: { name: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, phone: true },
      }),
    ]);
    const price =
      plan.priceMinor === 0
        ? 'free'
        : `₹${(plan.priceMinor / 100).toLocaleString('en-IN')}/${plan.interval.toLowerCase()}`;
    const who = [owner?.name, owner?.email, owner?.phone]
      .filter(Boolean)
      .join(' · ');
    await notifySuperAdmins(this.prisma, this.notifications, {
      type: 'billing.plan_requested',
      title: `${restaurant.name} wants the ${plan.name} plan`,
      body: `${price}${who ? ` — ${who}` : ''}${dto.message ? ` — “${dto.message}”` : ''}. Activate it in Admin → Restaurants once paid.`,
    }).catch((err) =>
      this.logger.warn(`plan request notification failed: ${String(err)}`),
    );
    return this.status(restaurantId);
  }

  listPayments(restaurantId: string) {
    return this.prisma.subscriptionPayment.findMany({
      where: { restaurantId, status: 'PAID' },
      include: { plan: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  private async activePlan(planId: string) {
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { id: planId, isActive: true },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    return plan;
  }

  /**
   * Free trials are given by a super admin only (Admin → Restaurants →
   * Grant trial). A restaurant can ask for one: that is a plan request the
   * admins are notified about, never a trial that starts by itself.
   */
  async requestTrial(restaurantId: string, userId: string, planId: string) {
    const plan = await this.activePlan(planId);
    const existing = await this.prisma.restaurantSubscription.findUnique({
      where: { restaurantId },
    });
    if (existing && hasAccess(existing, new Date())) {
      throw new BadRequestException('You already have an active subscription');
    }
    return this.requestPlan(restaurantId, userId, {
      planId: plan.id,
      message:
        plan.trialDays > 0
          ? `Asked for the ${plan.trialDays}-day free trial`
          : 'Asked for a free trial',
    });
  }

  // ─── Branches ────────────────────────────────────────────────────────────

  private async branchSettings() {
    const s = await this.prisma.platformSettings.findUnique({
      where: { id: 'default' },
    });
    return {
      mode: (s?.branchMode ?? 'ADMIN_ONLY') as
        'ADMIN_ONLY' | 'FREE' | 'ONE_TIME' | 'MONTHLY',
      included: s?.includedBranches ?? 1,
      priceMinor: s?.branchPriceMinor ?? 0,
    };
  }

  /**
   * What adding a branch takes for this restaurant, under the rule a super
   * admin set (Admin → Settings): free, a one-time payment per extra branch,
   * a monthly charge per extra branch (added to each renewal), or allowed by
   * an admin one at a time. Branches an admin granted are always free.
   */
  async branchPolicy(restaurantId: string) {
    const [settings, restaurant, used] = await Promise.all([
      this.branchSettings(),
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        select: { extraBranches: true },
      }),
      this.prisma.branch.count({ where: { restaurantId, isActive: true } }),
    ]);
    const paidUpTo = settings.included + restaurant.extraBranches;
    const unlimited = settings.mode === 'FREE' || settings.mode === 'MONTHLY';
    const canAdd = unlimited || used < paidUpTo;
    // MONTHLY: branches beyond the included + granted ones are charged per month.
    const monthlyExtra =
      settings.mode === 'MONTHLY' ? Math.max(0, used - paidUpTo) : 0;
    return {
      mode: settings.mode,
      included: settings.included,
      granted: restaurant.extraBranches,
      used,
      allowed: unlimited ? null : paidUpTo,
      canAdd,
      priceMinor: settings.priceMinor,
      currency: 'INR',
      onlinePayments: !!razorpayConfig(),
      monthlyExtra,
      // What adding one more branch costs right now.
      nextBranchCost:
        settings.mode === 'MONTHLY' && used >= paidUpTo
          ? { kind: 'MONTHLY' as const, amountMinor: settings.priceMinor }
          : settings.mode === 'ONE_TIME' && !canAdd
            ? { kind: 'ONE_TIME' as const, amountMinor: settings.priceMinor }
            : null,
    };
  }

  /** Extra charge per billing period for branches beyond the paid-up count (MONTHLY mode). */
  async branchAddOnMinor(
    restaurantId: string,
    interval: keyof typeof INTERVAL_MONTHS,
  ) {
    const p = await this.branchPolicy(restaurantId);
    return p.monthlyExtra * p.priceMinor * INTERVAL_MONTHS[interval];
  }

  /** One-time payment for one more branch (ONE_TIME mode). */
  async buyBranch(
    restaurantId: string,
    prefill: { name: string; email: string | null },
  ) {
    const policy = await this.branchPolicy(restaurantId);
    if (policy.mode !== 'ONE_TIME')
      throw new BadRequestException(
        'Branches are not sold one by one on this plan',
      );
    if (policy.canAdd)
      throw new BadRequestException(
        'You can already add a branch — no payment needed',
      );
    if (policy.priceMinor <= 0)
      throw new BadRequestException('Ask Rasoi OS to allow another branch');
    const config = razorpayConfig();
    if (!config) {
      throw new ServiceUnavailableException(
        "Online payments aren't set up yet — ask Rasoi OS to allow another branch.",
      );
    }
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: { name: true },
    });
    let order: RazorpayOrder;
    try {
      order = await createRazorpayOrder(config, {
        amount: policy.priceMinor,
        currency: 'INR',
        receipt: `br_${restaurantId.slice(-10)}_${Date.now()}`,
        notes: { restaurantId, purpose: 'BRANCH' },
      });
    } catch (err) {
      this.logger.error(`Razorpay order failed: ${String(err)}`);
      throw new ServiceUnavailableException(
        'Could not start the payment. Please try again in a minute.',
      );
    }
    await this.prisma.subscriptionPayment.create({
      data: {
        restaurantId,
        purpose: 'BRANCH',
        razorpayOrderId: order.id,
        amountMinor: order.amount,
        currency: order.currency,
      },
    });
    return {
      kind: 'payment' as const,
      keyId: config.keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      planName: 'One more branch',
      restaurantName: restaurant.name,
      prefill,
    };
  }

  // ─── Storefront website ──────────────────────────────────────────────────

  /**
   * Whether this restaurant may publish its storefront website, and if not,
   * what it takes. Order of precedence: blocked by an admin (never) →
   * granted by an admin, or a plan whose features include "storefront"
   * (always) → the platform rule: FREE, ONE_TIME (paid once), MONTHLY (paid
   * up to a date), ADMIN_ONLY (waits for an admin).
   */
  async storefrontAccess(restaurantId: string) {
    const [s, r, sub] = await Promise.all([
      this.prisma.platformSettings.findUnique({ where: { id: 'default' } }),
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        select: {
          storefrontGranted: true,
          storefrontBlocked: true,
          storefrontPaidAt: true,
          storefrontPaidUntil: true,
          storefrontTrialEndsAt: true,
        },
      }),
      this.prisma.restaurantSubscription.findUnique({
        where: { restaurantId },
        include: { plan: { select: { name: true, features: true } } },
      }),
    ]);
    const mode = (s?.storefrontMode ?? 'FREE') as
      'FREE' | 'ADMIN_ONLY' | 'ONE_TIME' | 'MONTHLY' | 'TERMS';
    const priceMinor = s?.storefrontPriceMinor ?? 0;
    const terms =
      mode === 'TERMS' ? storefrontTerms(s?.storefrontTerms, priceMinor) : [];
    const trialDays = s?.storefrontTrialDays ?? 30;
    const now = new Date();
    const trialEndsAt = r.storefrontTrialEndsAt;
    const trialActive = !!trialEndsAt && trialEndsAt > now;
    const paidMode =
      mode === 'ONE_TIME' || mode === 'MONTHLY' || mode === 'TERMS';
    const afterTrial = `After the free trial you'll need ${
      mode === 'TERMS' ? termChoices(terms) : 'to buy the storefront'
    } to keep your site live.`;
    const planActive =
      !!sub &&
      ['ACTIVE', 'TRIALING'].includes(sub.status) &&
      (!sub.currentPeriodEnd ||
        sub.currentPeriodEnd > now ||
        sub.status === 'TRIALING');
    const inPlan =
      planActive &&
      (sub.plan?.features ?? []).some((f) =>
        f.toLowerCase().includes('storefront'),
      );
    let allowed: boolean;
    let reason: string;
    if (r.storefrontBlocked) {
      allowed = false;
      reason = 'Turned off by Rasoi OS — contact support';
    } else if (r.storefrontGranted) {
      allowed = true;
      reason = 'Enabled by Rasoi OS';
    } else if (inPlan) {
      allowed = true;
      reason = `Included in your ${sub.plan!.name} plan`;
    } else if (mode === 'FREE') {
      allowed = true;
      reason = 'Free';
    } else if (mode === 'ONE_TIME') {
      allowed = !!r.storefrontPaidAt;
      reason = allowed ? 'Paid (lifetime)' : 'One-time payment needed';
    } else if (
      (mode === 'MONTHLY' || mode === 'TERMS') &&
      !!r.storefrontPaidUntil &&
      r.storefrontPaidUntil > now
    ) {
      allowed = true;
      reason = `Paid until ${r.storefrontPaidUntil.toISOString().slice(0, 10)}`;
    } else if (paidMode && trialActive) {
      allowed = true;
      reason = `Free trial until ${trialEndsAt.toISOString().slice(0, 10)}`;
    } else if (mode === 'MONTHLY' || mode === 'TERMS') {
      allowed = false;
      reason = r.storefrontPaidUntil
        ? 'Subscription expired — renew to keep the site live'
        : trialEndsAt
          ? 'Free trial ended — buy a plan to keep the site live'
          : mode === 'TERMS'
            ? `Buy ${termChoices(terms)} to go live`
            : 'Monthly subscription needed';
    } else {
      allowed = false;
      reason = 'Ask Rasoi OS to turn on your storefront';
    }
    // TERMS is a top-up on the POS plan: with subscriptions required, it can
    // only be bought while the POS plan itself is active.
    const needsPosPlan =
      mode === 'TERMS' &&
      (s?.storefrontNeedsPlan ?? true) &&
      (s?.requireSubscription ?? false) &&
      !planActive;
    const covered = r.storefrontBlocked || r.storefrontGranted || inPlan;
    return {
      allowed,
      reason,
      mode,
      priceMinor,
      currency: 'INR',
      terms,
      needsPosPlan,
      trialDays,
      trialEndsAt,
      trialActive,
      canClaimTrial:
        paidMode && !covered && !allowed && !trialEndsAt && trialDays > 0,
      afterTrial,
      inPlan,
      granted: r.storefrontGranted,
      blocked: r.storefrontBlocked,
      paidAt: r.storefrontPaidAt,
      paidUntil: r.storefrontPaidUntil,
      onlinePayments: !!razorpayConfig(),
      canBuy:
        !r.storefrontBlocked &&
        !r.storefrontGranted &&
        !inPlan &&
        (mode === 'TERMS'
          ? terms.length > 0 && !needsPosPlan
          : (mode === 'ONE_TIME' || mode === 'MONTHLY') &&
            priceMinor > 0 &&
            // Monthly can be renewed early; one-time is bought once.
            (mode === 'MONTHLY' || !allowed)),
    };
  }

  /**
   * The free storefront trial: any restaurant, new or old, can start it once
   * by itself. When it ends the site needs a bought term to stay live.
   */
  async claimStorefrontTrial(restaurantId: string) {
    const access = await this.storefrontAccess(restaurantId);
    if (!access.canClaimTrial) {
      throw new BadRequestException(
        access.trialEndsAt
          ? 'The free trial has already been used'
          : access.allowed
            ? 'Your storefront is already active'
            : 'No free trial is offered right now',
      );
    }
    const ends = new Date();
    ends.setDate(ends.getDate() + access.trialDays);
    // Conditional: a double tap can't start two trials.
    await this.prisma.restaurant.updateMany({
      where: { id: restaurantId, storefrontTrialEndsAt: null },
      data: { storefrontTrialEndsAt: ends },
    });
    return this.storefrontAccess(restaurantId);
  }

  /** Razorpay order for the storefront (ONE_TIME, a MONTHLY month, or a TERMS term). */
  async buyStorefront(
    restaurantId: string,
    prefill: { name: string; email: string | null },
    months?: number,
  ) {
    const access = await this.storefrontAccess(restaurantId);
    if (access.needsPosPlan) {
      throw new BadRequestException(
        'The online store is a top-up on your POS plan — renew the POS plan first.',
      );
    }
    const term =
      access.mode === 'TERMS'
        ? (access.terms.find((t) => t.months === months) ?? null)
        : null;
    if (access.mode === 'TERMS' && !term) {
      throw new BadRequestException(`Choose ${termChoices(access.terms)}`);
    }
    if (!access.canBuy)
      throw new BadRequestException(
        access.allowed
          ? 'Your storefront is already active'
          : 'The storefront is not sold online — ask Rasoi OS to turn it on',
      );
    const config = razorpayConfig();
    if (!config) {
      throw new ServiceUnavailableException(
        "Online payments aren't set up yet — ask Rasoi OS to turn on your storefront.",
      );
    }
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: { name: true },
    });
    let order: RazorpayOrder;
    try {
      order = await createRazorpayOrder(config, {
        amount: term ? term.priceMinor : access.priceMinor,
        currency: 'INR',
        receipt: `sf_${restaurantId.slice(-10)}_${Date.now()}`,
        notes: { restaurantId, purpose: 'STOREFRONT' },
      });
    } catch (err) {
      this.logger.error(`Razorpay order failed: ${String(err)}`);
      throw new ServiceUnavailableException(
        'Could not start the payment. Please try again in a minute.',
      );
    }
    await this.prisma.subscriptionPayment.create({
      data: {
        restaurantId,
        purpose: 'STOREFRONT',
        razorpayOrderId: order.id,
        amountMinor: order.amount,
        currency: order.currency,
        months: term?.months ?? null,
      },
    });
    return {
      kind: 'payment' as const,
      keyId: config.keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      planName: term
        ? `Online storefront — ${term.label}`
        : access.mode === 'MONTHLY'
          ? 'Online storefront — 1 month'
          : 'Online storefront',
      restaurantName: restaurant.name,
      prefill,
    };
  }

  /** Ask the platform team to turn on the storefront (ADMIN_ONLY / no online payments). */
  async requestStorefront(restaurantId: string, userId: string, note?: string) {
    const [restaurant, user] = await Promise.all([
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        select: { name: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, phone: true },
      }),
    ]);
    const who = [user?.name, user?.email, user?.phone]
      .filter(Boolean)
      .join(' · ');
    await notifySuperAdmins(this.prisma, this.notifications, {
      type: 'billing.plan_requested',
      title: `${restaurant.name} wants the online storefront`,
      body: `${who ? `${who}` : 'Owner request'}${note ? ` — “${note}”` : ''}. Turn it on in Admin → Restaurants.`,
    });
    return { ok: true };
  }

  /** Super admin: grant / block / set paid-until by hand. */
  async adminStorefront(
    restaurantId: string,
    dto: { granted?: boolean; blocked?: boolean; paidUntil?: Date | null },
  ) {
    await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        ...(dto.granted !== undefined
          ? { storefrontGranted: dto.granted }
          : {}),
        ...(dto.blocked !== undefined
          ? { storefrontBlocked: dto.blocked }
          : {}),
        ...(dto.paidUntil !== undefined
          ? { storefrontPaidUntil: dto.paidUntil }
          : {}),
      },
    });
    return this.storefrontAccess(restaurantId);
  }

  /** Ask the platform team to allow another branch (ADMIN_ONLY, or no online payments). */
  async requestBranch(restaurantId: string, userId: string, note?: string) {
    const [restaurant, user, policy] = await Promise.all([
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        select: { name: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, phone: true },
      }),
      this.branchPolicy(restaurantId),
    ]);
    const who = [user?.name, user?.email, user?.phone]
      .filter(Boolean)
      .join(' · ');
    await notifySuperAdmins(this.prisma, this.notifications, {
      type: 'billing.plan_requested',
      title: `${restaurant.name} wants another branch`,
      body: `Runs ${policy.used} of ${policy.allowed ?? '∞'} allowed${who ? ` — ${who}` : ''}${note ? ` — “${note}”` : ''}. Allow it in Admin → Restaurants → Branches.`,
    });
    return { ok: true };
  }

  /** Free plans activate straight away; paid ones return a Razorpay order to pay. */
  async checkout(
    restaurantId: string,
    planId: string,
    prefill: { name: string; email: string | null },
  ) {
    const plan = await this.activePlan(planId);
    if (plan.priceMinor === 0) {
      const data = {
        planId: plan.id,
        status: 'ACTIVE' as const,
        currentPeriodEnd: null,
      };
      await this.prisma.restaurantSubscription.upsert({
        where: { restaurantId },
        create: { restaurantId, ...data },
        update: data,
      });
      await this.resolveRequests(restaurantId);
      this.invalidate(restaurantId);
      return {
        kind: 'activated' as const,
        status: await this.status(restaurantId),
      };
    }

    const config = razorpayConfig();
    if (!config) {
      throw new ServiceUnavailableException(
        "Online payments aren't set up yet. Please contact Rasoi OS support.",
      );
    }
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: { name: true },
    });
    let order: RazorpayOrder;
    try {
      order = await createRazorpayOrder(config, {
        // Plus extra branches when they are charged per month.
        amount:
          plan.priceMinor +
          (await this.branchAddOnMinor(restaurantId, plan.interval)),
        currency: plan.currency,
        // Razorpay caps receipt at 40 chars.
        receipt: `sub_${restaurantId.slice(-10)}_${Date.now()}`,
        notes: { restaurantId, planId: plan.id },
      });
    } catch (err) {
      this.logger.error(`Razorpay order failed: ${String(err)}`);
      throw new ServiceUnavailableException(
        'Could not start the payment. Please try again in a minute.',
      );
    }
    await this.prisma.subscriptionPayment.create({
      data: {
        restaurantId,
        planId: plan.id,
        razorpayOrderId: order.id,
        amountMinor: order.amount,
        currency: order.currency,
      },
    });
    return {
      kind: 'payment' as const,
      keyId: config.keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      planName: plan.name,
      restaurantName: restaurant.name,
      prefill,
    };
  }

  async verifyPayment(restaurantId: string, dto: VerifyRazorpayPaymentDto) {
    const config = razorpayConfig();
    if (!config)
      throw new ServiceUnavailableException('Payments not configured');
    const payment = await this.prisma.subscriptionPayment.findFirst({
      where: { razorpayOrderId: dto.razorpay_order_id, restaurantId },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (
      !verifyPaymentSignature(
        config.keySecret,
        dto.razorpay_order_id,
        dto.razorpay_payment_id,
        dto.razorpay_signature,
      )
    ) {
      throw new BadRequestException('Payment signature is invalid');
    }
    await this.markPaid(dto.razorpay_order_id, dto.razorpay_payment_id);
    return this.status(restaurantId);
  }

  /**
   * Idempotent: the checkout callback and the Razorpay webhook can both
   * report the same payment, in either order — only the first one to flip
   * the row out of CREATED extends the subscription.
   */
  private async markPaid(orderId: string, paymentId: string) {
    const restaurantId = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.subscriptionPayment.updateMany({
        where: { razorpayOrderId: orderId, status: { not: 'PAID' } },
        data: {
          status: 'PAID',
          razorpayPaymentId: paymentId,
          paidAt: new Date(),
        },
      });
      if (claimed.count === 0) return null;
      const payment = await tx.subscriptionPayment.findUniqueOrThrow({
        where: { razorpayOrderId: orderId },
        include: { plan: true },
      });
      if (payment.purpose === 'WALLET') {
        // WhatsApp message credit.
        const r = await tx.restaurant.update({
          where: { id: payment.restaurantId },
          data: { waWalletMinor: { increment: payment.amountMinor } },
          select: { waWalletMinor: true },
        });
        await tx.walletTransaction.create({
          data: {
            restaurantId: payment.restaurantId,
            kind: 'TOPUP',
            amountMinor: payment.amountMinor,
            balanceAfter: r.waWalletMinor,
            note: `Online top-up (${paymentId})`,
          },
        });
        return payment.restaurantId;
      }
      if (payment.purpose === 'STOREFRONT') {
        const settings = await tx.platformSettings.findUnique({
          where: { id: 'default' },
        });
        const r = await tx.restaurant.findUniqueOrThrow({
          where: { id: payment.restaurantId },
          select: { storefrontPaidUntil: true, storefrontTrialEndsAt: true },
        });
        const now = new Date();
        if (payment.months) {
          // A bought term: starts after the paid period / free trial.
          await tx.restaurant.update({
            where: { id: payment.restaurantId },
            data: {
              storefrontPaidAt: now,
              storefrontPaidUntil: termEnd(
                now,
                payment.months,
                r.storefrontPaidUntil,
                r.storefrontTrialEndsAt,
              ),
            },
          });
        } else if (settings?.storefrontMode === 'MONTHLY') {
          // A month from today, or from the current end if renewed early.
          const from =
            r.storefrontPaidUntil && r.storefrontPaidUntil > now
              ? r.storefrontPaidUntil
              : now;
          const until = new Date(from);
          until.setMonth(until.getMonth() + 1);
          await tx.restaurant.update({
            where: { id: payment.restaurantId },
            data: { storefrontPaidAt: now, storefrontPaidUntil: until },
          });
        } else {
          await tx.restaurant.update({
            where: { id: payment.restaurantId },
            data: { storefrontPaidAt: now },
          });
        }
        return payment.restaurantId;
      }
      if (payment.purpose === 'BRANCH') {
        // One more branch, for good.
        await tx.restaurant.update({
          where: { id: payment.restaurantId },
          data: { extraBranches: { increment: 1 } },
        });
        return payment.restaurantId;
      }
      if (!payment.plan) return payment.restaurantId;
      const sub = await tx.restaurantSubscription.findUnique({
        where: { restaurantId: payment.restaurantId },
      });
      const { start, end } = nextPeriod(sub, payment.plan.interval, new Date());
      await tx.subscriptionPayment.update({
        where: { id: payment.id },
        data: { periodStart: start, periodEnd: end },
      });
      const data = {
        planId: payment.plan.id,
        status: 'ACTIVE' as const,
        currentPeriodEnd: end,
      };
      await tx.restaurantSubscription.upsert({
        where: { restaurantId: payment.restaurantId },
        create: { restaurantId: payment.restaurantId, ...data },
        update: data,
      });
      if (payment.plan.bonusWaCreditMinor > 0) {
        // e.g. the bundle's free WhatsApp bill credit, with each payment.
        const r = await tx.restaurant.update({
          where: { id: payment.restaurantId },
          data: {
            waWalletMinor: { increment: payment.plan.bonusWaCreditMinor },
          },
          select: { waWalletMinor: true },
        });
        await tx.walletTransaction.create({
          data: {
            restaurantId: payment.restaurantId,
            kind: 'CREDIT',
            amountMinor: payment.plan.bonusWaCreditMinor,
            balanceAfter: r.waWalletMinor,
            note: `Free with the ${payment.plan.name} plan`,
          },
        });
      }
      return payment.restaurantId;
    });
    if (restaurantId) {
      await this.resolveRequests(restaurantId);
      this.invalidate(restaurantId);
    }
  }

  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ) {
    const secret = razorpayConfig()?.webhookSecret;
    if (!secret)
      throw new ServiceUnavailableException('Webhook not configured');
    if (
      !rawBody ||
      !signature ||
      !verifyWebhookSignature(secret, rawBody, signature)
    ) {
      throw new BadRequestException('Invalid webhook signature');
    }
    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
    };
    const entity = event.payload?.payment?.entity;
    if (!entity?.order_id || !entity.id) return { ok: true };
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const known = await this.prisma.subscriptionPayment.findUnique({
        where: { razorpayOrderId: entity.order_id },
      });
      if (known) await this.markPaid(entity.order_id, entity.id);
    } else if (event.event === 'payment.failed') {
      await this.prisma.subscriptionPayment.updateMany({
        where: { razorpayOrderId: entity.order_id, status: 'CREATED' },
        data: { status: 'FAILED', razorpayPaymentId: entity.id },
      });
    }
    return { ok: true };
  }

  // ─── Super admin ─────────────────────────────────────────────────────────

  async platformSettings() {
    const s = await this.prisma.platformSettings.findUnique({
      where: { id: 'default' },
    });
    const config = razorpayConfig();
    return {
      requireSubscription: s?.requireSubscription ?? false,
      ...appDownloadsOf(s),
      branchMode: s?.branchMode ?? 'ADMIN_ONLY',
      includedBranches: s?.includedBranches ?? 1,
      branchPriceMinor: s?.branchPriceMinor ?? 0,
      waMessagePriceMinor: s?.waMessagePriceMinor ?? 15,
      waMinTopUpMinor: s?.waMinTopUpMinor ?? 10000,
      waTrialCreditMinor: s?.waTrialCreditMinor ?? 0,
      waBookingPriceMinor: s?.waBookingPriceMinor ?? null,
      storefrontMode: s?.storefrontMode ?? 'FREE',
      storefrontPriceMinor: s?.storefrontPriceMinor ?? 0,
      storefrontTerms: (Array.isArray(s?.storefrontTerms)
        ? s.storefrontTerms
        : [{ months: 6 }, { months: 12 }]) as {
        months: number;
        priceMinor?: number | null;
      }[],
      storefrontTrialDays: s?.storefrontTrialDays ?? 30,
      storefrontNeedsPlan: s?.storefrontNeedsPlan ?? true,
      razorpayConfigured: !!config,
      razorpayKeyId: config?.keyId ?? null,
      razorpayWebhookConfigured: !!config?.webhookSecret,
    };
  }

  async updatePlatformSettings(dto: PlatformSettingsDto) {
    await this.prisma.platformSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...dto },
      update: dto,
    });
    this.requireCache = null;
    this.invalidate();
    return this.platformSettings();
  }

  async overview() {
    const now = new Date();
    const [restaurants, subs, revenue, plans, planRequests] = await Promise.all(
      [
        this.prisma.restaurant.count(),
        this.prisma.restaurantSubscription.findMany({
          select: { status: true, trialEndsAt: true, currentPeriodEnd: true },
        }),
        this.prisma.subscriptionPayment.aggregate({
          where: { status: 'PAID' },
          _sum: { amountMinor: true },
        }),
        this.prisma.subscriptionPlan.count({ where: { isActive: true } }),
        this.prisma.planRequest.count({ where: { status: 'OPEN' } }),
      ],
    );
    const counts = { TRIALING: 0, ACTIVE: 0, EXPIRED: 0, CANCELLED: 0 };
    for (const s of subs) {
      const st = effectiveStatus(s, now);
      if (st !== 'NONE') counts[st] += 1;
    }
    return {
      restaurants,
      noSubscription: restaurants - subs.length,
      trialing: counts.TRIALING,
      active: counts.ACTIVE,
      expired: counts.EXPIRED,
      cancelled: counts.CANCELLED,
      revenueMinor: revenue._sum.amountMinor ?? 0,
      activePlans: plans,
      planRequests,
    };
  }

  listAllPlans() {
    return this.prisma.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { priceMinor: 'asc' }],
      include: { _count: { select: { subscriptions: true } } },
    });
  }

  createPlan(dto: SubscriptionPlanDto) {
    return this.prisma.subscriptionPlan.create({ data: dto });
  }

  async updatePlan(id: string, dto: UpdateSubscriptionPlanDto) {
    await this.prisma.subscriptionPlan.findUniqueOrThrow({ where: { id } });
    return this.prisma.subscriptionPlan.update({ where: { id }, data: dto });
  }

  /** Plans with subscribers or payments are archived (deactivated), never deleted. */
  async deletePlan(id: string) {
    const plan = await this.prisma.subscriptionPlan.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { subscriptions: true, payments: true } } },
    });
    if (plan._count.subscriptions > 0 || plan._count.payments > 0) {
      await this.prisma.subscriptionPlan.update({
        where: { id },
        data: { isActive: false },
      });
      return { archived: true };
    }
    await this.prisma.subscriptionPlan.delete({ where: { id } });
    return { deleted: true };
  }

  listRestaurants(search?: string) {
    return this.restaurantRows(
      search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              {
                users: {
                  some: { email: { contains: search, mode: 'insensitive' } },
                },
              },
            ],
          }
        : undefined,
    );
  }

  private async restaurantRows(where?: Prisma.RestaurantWhereInput) {
    const now = new Date();
    const rows = await this.prisma.restaurant.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        name: true,
        logoUrl: true,
        createdAt: true,
        extraBranches: true,
        storefrontSlug: true,
        storefrontGranted: true,
        storefrontBlocked: true,
        storefrontPaidAt: true,
        storefrontPaidUntil: true,
        _count: { select: { branches: true } },
        users: {
          where: { role: { name: 'OWNER' } },
          select: { name: true, email: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
        subscription: {
          include: { plan: { select: { id: true, name: true } } },
        },
        planRequests: {
          where: { status: 'OPEN' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            planId: true,
            message: true,
            createdAt: true,
            plan: { select: { name: true } },
          },
        },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      logoUrl: r.logoUrl,
      createdAt: r.createdAt,
      branches: r._count.branches,
      extraBranches: r.extraBranches,
      storefront: {
        slug: r.storefrontSlug,
        granted: r.storefrontGranted,
        blocked: r.storefrontBlocked,
        paidAt: r.storefrontPaidAt,
        paidUntil: r.storefrontPaidUntil,
      },
      owner: r.users[0] ?? null,
      planRequest: r.planRequests[0]
        ? {
            planId: r.planRequests[0].planId,
            planName: r.planRequests[0].plan?.name ?? null,
            message: r.planRequests[0].message,
            createdAt: r.planRequests[0].createdAt,
          }
        : null,
      subscription: r.subscription
        ? {
            status: effectiveStatus(r.subscription, now),
            plan: r.subscription.plan,
            trialEndsAt: r.subscription.trialEndsAt,
            currentPeriodEnd: r.subscription.currentPeriodEnd,
            accessEndsAt: accessEndsAt(r.subscription, now) ?? null,
            trialUsed: r.subscription.trialUsed,
            notes: r.subscription.notes,
          }
        : null,
    }));
  }

  async adminUpdateSubscription(
    restaurantId: string,
    dto: AdminUpdateSubscriptionDto,
  ) {
    await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
    });
    const now = new Date();
    const sub = await this.prisma.restaurantSubscription.findUnique({
      where: { restaurantId },
    });
    let data: {
      planId?: string | null;
      status?: 'TRIALING' | 'ACTIVE' | 'CANCELLED';
      trialEndsAt?: Date | null;
      currentPeriodEnd?: Date | null;
      trialUsed?: boolean;
      notes?: string;
    };
    switch (dto.action) {
      case 'grant_trial': {
        if (dto.planId)
          await this.prisma.subscriptionPlan.findUniqueOrThrow({
            where: { id: dto.planId },
          });
        data = {
          status: 'TRIALING',
          trialEndsAt: addDays(now, dto.days),
          currentPeriodEnd: null,
          trialUsed: true,
          ...(dto.planId ? { planId: dto.planId } : {}),
        };
        break;
      }
      case 'extend': {
        const ends = accessEndsAt(sub, now);
        if (ends === null) {
          throw new BadRequestException(
            'This subscription has no end date to extend',
          );
        }
        const from = ends ?? now;
        data =
          sub?.status === 'TRIALING' && ends
            ? { trialEndsAt: addDays(from, dto.days) }
            : { status: 'ACTIVE', currentPeriodEnd: addDays(from, dto.days) };
        break;
      }
      case 'activate': {
        await this.prisma.subscriptionPlan.findUniqueOrThrow({
          where: { id: dto.planId },
        });
        if (dto.until <= now)
          throw new BadRequestException('"Active until" must be in the future');
        data = {
          status: 'ACTIVE',
          planId: dto.planId,
          currentPeriodEnd: dto.until,
        };
        break;
      }
      case 'cancel':
        data = { status: 'CANCELLED' };
        break;
      case 'note':
        data = { notes: dto.notes };
        break;
      case 'extra_branches':
        // Lives on the restaurant, not the subscription row.
        await this.prisma.restaurant.update({
          where: { id: restaurantId },
          data: { extraBranches: dto.extraBranches },
        });
        return (await this.restaurantRows({ id: restaurantId }))[0];
    }
    await this.prisma.restaurantSubscription.upsert({
      where: { restaurantId },
      create: { restaurantId, status: 'CANCELLED', ...data },
      update: data,
    });
    if (
      dto.action === 'grant_trial' ||
      dto.action === 'extend' ||
      dto.action === 'activate'
    ) {
      await this.resolveRequests(restaurantId);
    }
    this.invalidate(restaurantId);
    return (await this.restaurantRows({ id: restaurantId }))[0];
  }

  listAllPayments() {
    return this.prisma.subscriptionPayment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        plan: { select: { name: true } },
        restaurant: { select: { name: true } },
      },
    });
  }
}

/** The Rasoi OS Android app (a WebView wrapper) until a super admin sets another link. */
export const DEFAULT_ANDROID_APK_URL =
  'https://drive.google.com/file/d/1FxFWZLr3NCtogFA0g631ZbPxBNuZ6ak1/view?usp=sharing';

/** Download links owners see under Settings -> Apps. */
export function appDownloadsOf(
  s: {
    androidApkUrl: string | null;
    desktopAppUrl: string | null;
    desktopAppVersion: string | null;
  } | null,
) {
  return {
    androidApkUrl: s?.androidApkUrl ?? DEFAULT_ANDROID_APK_URL,
    desktopAppUrl: s?.desktopAppUrl ?? null,
    desktopAppVersion: s?.desktopAppVersion ?? null,
  };
}
