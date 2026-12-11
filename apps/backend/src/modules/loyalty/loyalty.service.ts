import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import type {
  LoyaltyAdjustDto,
  LoyaltyProgramDto,
  LoyaltyRewardDto,
  LoyaltyTierDto,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { localDate } from '../../common/time';
import type { WalletService } from '../billing/wallet.service';
import {
  checkRedeem,
  consumeFifo,
  earnFor,
  isSameDayMonth,
  makeReferralCode,
  maxRedeemable,
  nextTier,
  tierFor,
  type ProgramRules,
  type TierRule,
} from './loyalty-rules';

type Db = PrismaService | Prisma.TransactionClient;

const ALL_KINDS = [
  'DINE_IN',
  'TAKEAWAY',
  'DELIVERY',
  'QR_ORDER',
  'KIOSK',
  'PHONE',
  'STOREFRONT',
];
const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 24 * 60 * 60 * 1000;

export type EffectiveProgram = ProgramRules & {
  /** False when the branch has never saved a program (restaurant defaults). */
  configured: boolean;
  name: string;
  signupBonus: number;
  birthdayBonus: number;
  anniversaryBonus: number;
  firstOnlineBonus: number;
  referrerBonus: number;
  refereeBonus: number;
  notifyWhatsApp: boolean;
};

/**
 * The loyalty engine: points or cashback per branch, tiers, bonuses
 * (sign-up, birthday, anniversary, first online order, referrals), a
 * rewards catalogue, expiry and a full ledger. `Customer.loyaltyPoints`
 * stays the balance; the ledger explains how it got there.
 */
@Injectable()
export class LoyaltyService {
  private readonly log = new Logger(LoyaltyService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Optional so unit tests (and OrdersService built by hand) can skip it.
    @Optional() private readonly wallet?: WalletService,
  ) {}

  // -------------------------------------------------------------------------
  // Program, tiers, rewards
  // -------------------------------------------------------------------------

  async program(branchId: string, db: Db = this.prisma): Promise<EffectiveProgram> {
    const row = await db.loyaltyProgram.findUnique({ where: { branchId } });
    if (row) {
      return {
        configured: true,
        enabled: row.enabled,
        name: row.name,
        mode: row.mode === 'CASHBACK' ? 'CASHBACK' : 'POINTS',
        earnPerCurrency: row.earnPerCurrency,
        pointValue: Number(row.pointValue),
        cashbackPercent: Number(row.cashbackPercent),
        minBillToEarn: Number(row.minBillToEarn),
        earnOn: row.earnOn,
        minPointsToRedeem: row.minPointsToRedeem,
        maxRedeemPercent: row.maxRedeemPercent,
        expiryDays: row.expiryDays,
        signupBonus: row.signupBonus,
        birthdayBonus: row.birthdayBonus,
        anniversaryBonus: row.anniversaryBonus,
        firstOnlineBonus: row.firstOnlineBonus,
        referrerBonus: row.referrerBonus,
        refereeBonus: row.refereeBonus,
        notifyWhatsApp: row.notifyWhatsApp,
      };
    }
    // Never configured: the restaurant-wide rules that existed before
    // per-branch programs, so nothing changes for existing restaurants.
    const branch = await db.branch.findUniqueOrThrow({
      where: { id: branchId },
      select: {
        restaurant: {
          select: { loyaltyEarnPerCurrency: true, loyaltyPointValue: true },
        },
      },
    });
    return {
      configured: false,
      enabled: true,
      name: 'Rewards',
      mode: 'POINTS',
      earnPerCurrency: branch.restaurant.loyaltyEarnPerCurrency,
      pointValue: Number(branch.restaurant.loyaltyPointValue),
      cashbackPercent: 0,
      minBillToEarn: 0,
      earnOn: ALL_KINDS,
      minPointsToRedeem: 0,
      maxRedeemPercent: 100,
      expiryDays: null,
      signupBonus: 0,
      birthdayBonus: 0,
      anniversaryBonus: 0,
      firstOnlineBonus: 0,
      referrerBonus: 0,
      refereeBonus: 0,
      notifyWhatsApp: false,
    };
  }

  async saveProgram(branchId: string, dto: LoyaltyProgramDto) {
    const data = {
      ...dto,
      expiryDays: dto.expiryDays && dto.expiryDays > 0 ? dto.expiryDays : null,
    };
    await this.prisma.loyaltyProgram.upsert({
      where: { branchId },
      create: { branchId, ...data },
      update: data,
    });
    return this.program(branchId);
  }

  async tiers(branchId: string, db: Db = this.prisma): Promise<(TierRule & { perks: string | null })[]> {
    const rows = await db.loyaltyTier.findMany({
      where: { branchId },
      orderBy: [{ minSpend: 'asc' }, { sortOrder: 'asc' }],
    });
    return rows.map((t) => ({
      id: t.id,
      name: t.name,
      minSpend: Number(t.minSpend),
      minVisits: t.minVisits,
      earnMultiplier: Number(t.earnMultiplier),
      color: t.color,
      perks: t.perks,
      sortOrder: t.sortOrder,
    }));
  }

  async saveTier(branchId: string, dto: LoyaltyTierDto, id?: string) {
    if (id) {
      const { count } = await this.prisma.loyaltyTier.updateMany({
        where: { id, branchId },
        data: dto,
      });
      if (!count) throw new NotFoundException('Tier not found');
      return this.prisma.loyaltyTier.findUniqueOrThrow({ where: { id } });
    }
    return this.prisma.loyaltyTier.create({ data: { branchId, ...dto } });
  }

  async deleteTier(branchId: string, id: string) {
    await this.prisma.loyaltyTier.deleteMany({ where: { id, branchId } });
    return { ok: true };
  }

  rewards(branchId: string, activeOnly = false) {
    return this.prisma.loyaltyReward.findMany({
      where: { branchId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: [{ sortOrder: 'asc' }, { pointsCost: 'asc' }],
    });
  }

  async saveReward(branchId: string, dto: LoyaltyRewardDto, id?: string) {
    if (id) {
      const { count } = await this.prisma.loyaltyReward.updateMany({
        where: { id, branchId },
        data: dto,
      });
      if (!count) throw new NotFoundException('Reward not found');
      return this.prisma.loyaltyReward.findUniqueOrThrow({ where: { id } });
    }
    return this.prisma.loyaltyReward.create({ data: { branchId, ...dto } });
  }

  async deleteReward(branchId: string, id: string) {
    await this.prisma.loyaltyReward.deleteMany({ where: { id, branchId } });
    return { ok: true };
  }

  // -------------------------------------------------------------------------
  // Redeeming (checkout)
  // -------------------------------------------------------------------------

  /**
   * The ₹ a redemption is worth on this bill, checked against the program's
   * rules. `rewardId` redeems a catalogue reward (its points cost, its
   * value) instead of a number of points.
   */
  async quoteRedeem(
    branchId: string,
    input: {
      customerId: string | null;
      points: number;
      rewardId?: string | null;
      billAmount: number;
    },
  ): Promise<{ points: number; amount: number; rewardId: string | null; rewardName?: string }> {
    if (!input.points && !input.rewardId) return { points: 0, amount: 0, rewardId: null };
    if (!input.customerId) {
      throw new BadRequestException(
        'Cannot redeem loyalty points without a customer on the order',
      );
    }
    const [program, customer] = await Promise.all([
      this.program(branchId),
      this.prisma.customer.findFirst({
        where: { id: input.customerId, branchId },
        select: { loyaltyPoints: true },
      }),
    ]);
    if (!customer) throw new BadRequestException('Customer not found');
    if (input.rewardId) {
      const reward = await this.prisma.loyaltyReward.findFirst({
        where: { id: input.rewardId, branchId, isActive: true },
      });
      if (!reward) throw new BadRequestException('That reward is no longer available');
      if (!program.enabled) throw new BadRequestException('The loyalty program is turned off');
      if (customer.loyaltyPoints < reward.pointsCost) {
        throw new BadRequestException(
          `${reward.name} needs ${reward.pointsCost} points — the customer has ${customer.loyaltyPoints}`,
        );
      }
      return {
        points: reward.pointsCost,
        amount: round2(Math.min(Number(reward.value), Math.max(0, input.billAmount))),
        rewardId: reward.id,
        rewardName: reward.name,
      };
    }
    try {
      const r = checkRedeem(program, {
        points: input.points,
        balance: customer.loyaltyPoints,
        billAmount: input.billAmount,
      });
      return { ...r, rewardId: null };
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
  }

  /** Spends points inside the checkout transaction (guarded, FIFO, ledgered). */
  async redeem(
    tx: Prisma.TransactionClient,
    input: {
      branchId: string;
      customerId: string;
      orderId: string;
      points: number;
      note?: string;
      userId?: string | null;
    },
  ) {
    if (input.points <= 0) return;
    // Guarded atomic decrement: two concurrent checkouts can't both spend
    // the same balance.
    const { count } = await tx.customer.updateMany({
      where: { id: input.customerId, loyaltyPoints: { gte: input.points } },
      data: { loyaltyPoints: { decrement: input.points } },
    });
    if (!count) {
      throw new BadRequestException(
        'Customer loyalty balance changed — please retry checkout',
      );
    }
    await this.spendFifo(tx, input.customerId, input.points);
    await tx.loyaltyTransaction.create({
      data: {
        branchId: input.branchId,
        customerId: input.customerId,
        type: 'REDEEM',
        points: -input.points,
        orderId: input.orderId,
        note: input.note ?? null,
        createdById: input.userId ?? null,
      },
    });
  }

  private async spendFifo(tx: Db, customerId: string, points: number) {
    const rows = await tx.loyaltyTransaction.findMany({
      where: { customerId, remaining: { gt: 0 } },
      orderBy: [{ expiresAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      select: { id: true, remaining: true },
    });
    for (const [id, remaining] of consumeFifo(rows, points)) {
      await tx.loyaltyTransaction.update({ where: { id }, data: { remaining } });
    }
  }

  // -------------------------------------------------------------------------
  // Earning (a bill is paid)
  // -------------------------------------------------------------------------

  /**
   * Runs inside the checkout transaction once a bill is fully paid: updates
   * the customer's spend / visits, gives points or cashback (with the tier
   * multiplier), and the first-online-order and referral bonuses.
   */
  async onPaid(
    tx: Prisma.TransactionClient,
    input: {
      branchId: string;
      customerId: string;
      orderId: string;
      kind: string;
      netSpend: number;
      userId?: string | null;
    },
  ): Promise<{ points: number; cashback: number; bonus: number }> {
    const program = await this.program(input.branchId, tx);
    const before = await tx.customer.update({
      where: { id: input.customerId },
      data: {
        lifetimeSpend: { increment: Math.max(0, input.netSpend) },
        visitCount: { increment: 1 },
        lastVisitAt: new Date(),
      },
      select: {
        lifetimeSpend: true,
        visitCount: true,
        referredById: true,
      },
    });
    const tiers = await this.tiers(input.branchId, tx);
    // The tier is judged on the spend *before* this bill (the bill that
    // takes a customer up a tier earns at the old rate).
    const tier = tierFor(tiers, {
      lifetimeSpend: Number(before.lifetimeSpend) - Math.max(0, input.netSpend),
      visitCount: before.visitCount - 1,
    });
    const earned = earnFor(program, {
      netSpend: input.netSpend,
      kind: input.kind,
      multiplier: tier?.earnMultiplier,
    });
    const expiresAt = program.expiryDays
      ? new Date(Date.now() + program.expiryDays * DAY)
      : null;
    if (earned.points > 0) {
      await tx.customer.update({
        where: { id: input.customerId },
        data: { loyaltyPoints: { increment: earned.points } },
      });
      await tx.loyaltyTransaction.create({
        data: {
          branchId: input.branchId,
          customerId: input.customerId,
          type: 'EARN',
          points: earned.points,
          remaining: earned.points,
          expiresAt,
          orderId: input.orderId,
          note: tier && tier.earnMultiplier !== 1 ? `${tier.name} ×${tier.earnMultiplier}` : null,
          createdById: input.userId ?? null,
        },
      });
    }
    if (earned.cashback > 0) {
      await tx.customer.update({
        where: { id: input.customerId },
        data: { walletBalance: { increment: earned.cashback } },
      });
      await tx.loyaltyTransaction.create({
        data: {
          branchId: input.branchId,
          customerId: input.customerId,
          type: 'CASHBACK',
          amount: earned.cashback,
          orderId: input.orderId,
          note: `${program.cashbackPercent}% cashback${tier && tier.earnMultiplier !== 1 ? ` (${tier.name} ×${tier.earnMultiplier})` : ''}`,
          createdById: input.userId ?? null,
        },
      });
    }

    let bonus = 0;
    if (program.enabled) {
      if (input.kind === 'STOREFRONT' && program.firstOnlineBonus > 0) {
        bonus += await this.grant(tx, {
          branchId: input.branchId,
          customerId: input.customerId,
          type: 'BONUS',
          points: program.firstOnlineBonus,
          key: 'first-online',
          note: 'First online order',
          orderId: input.orderId,
          expiresAt,
        });
      }
      // Referral: both sides are rewarded on the new customer's first paid bill.
      if (before.visitCount === 1 && before.referredById) {
        if (program.refereeBonus > 0) {
          bonus += await this.grant(tx, {
            branchId: input.branchId,
            customerId: input.customerId,
            type: 'REFERRAL',
            points: program.refereeBonus,
            key: 'referee',
            note: 'Joined with a friend’s code',
            orderId: input.orderId,
            expiresAt,
          });
        }
        if (program.referrerBonus > 0) {
          await this.grant(tx, {
            branchId: input.branchId,
            customerId: before.referredById,
            type: 'REFERRAL',
            points: program.referrerBonus,
            key: `referral:${input.customerId}`,
            note: 'Friend’s first order',
            orderId: input.orderId,
            expiresAt,
          });
        }
      }
    }
    return { ...earned, bonus };
  }

  /**
   * Gives bonus points once per `key` (a second call with the same key is a
   * no-op and returns 0). Safe inside or outside a transaction.
   */
  async grant(
    db: Db,
    input: {
      branchId: string;
      customerId: string;
      type: string;
      points: number;
      key?: string | null;
      note?: string | null;
      orderId?: string | null;
      expiresAt?: Date | null;
      userId?: string | null;
    },
  ): Promise<number> {
    if (input.points <= 0) return 0;
    if (input.key) {
      const exists = await db.loyaltyTransaction.findUnique({
        where: { customerId_key: { customerId: input.customerId, key: input.key } },
        select: { id: true },
      });
      if (exists) return 0;
    }
    await db.loyaltyTransaction.create({
      data: {
        branchId: input.branchId,
        customerId: input.customerId,
        type: input.type,
        points: input.points,
        remaining: input.points,
        expiresAt: input.expiresAt ?? null,
        key: input.key ?? null,
        note: input.note ?? null,
        orderId: input.orderId ?? null,
        createdById: input.userId ?? null,
      },
    });
    await db.customer.update({
      where: { id: input.customerId },
      data: { loyaltyPoints: { increment: input.points } },
    });
    return input.points;
  }

  /**
   * A customer record was created (POS, QR, storefront): gives them a
   * referral code, links the friend who referred them and the sign-up bonus.
   */
  async onJoined(customerId: string, opts: { referralCode?: string | null } = {}) {
    try {
      const c = await this.prisma.customer.findUnique({
        where: { id: customerId },
        select: { id: true, branchId: true, name: true, referralCode: true, referredById: true },
      });
      if (!c) return;
      const program = await this.program(c.branchId);
      if (!c.referralCode) await this.ensureReferralCode(c.id, c.branchId, c.name);
      if (opts.referralCode && !c.referredById) {
        await this.applyReferral(c.id, opts.referralCode);
      }
      if (program.enabled && program.signupBonus > 0) {
        await this.grant(this.prisma, {
          branchId: c.branchId,
          customerId: c.id,
          type: 'BONUS',
          points: program.signupBonus,
          key: 'signup',
          note: 'Welcome bonus',
          expiresAt: program.expiryDays
            ? new Date(Date.now() + program.expiryDays * DAY)
            : null,
        });
      }
    } catch (e) {
      // Joining the program never blocks creating the customer.
      this.log.warn(`loyalty onJoined failed: ${(e as Error).message}`);
    }
  }

  /**
   * Links a friend's referral code to a customer who hasn't had a paid bill
   * yet (the bonuses are given on that first bill). Returns whether it took.
   */
  async applyReferral(customerId: string, code: string) {
    const c = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, branchId: true, referredById: true, visitCount: true },
    });
    if (!c || c.referredById || c.visitCount > 0) return false;
    const friend = await this.prisma.customer.findFirst({
      where: {
        branchId: c.branchId,
        referralCode: code.trim().toUpperCase(),
        id: { not: c.id },
      },
      select: { id: true },
    });
    if (!friend) return false;
    await this.prisma.customer.update({
      where: { id: c.id },
      data: { referredById: friend.id },
    });
    return true;
  }

  async ensureReferralCode(customerId: string, branchId: string, name: string | null) {
    for (let i = 0; i < 5; i++) {
      try {
        const { referralCode } = await this.prisma.customer.update({
          where: { id: customerId },
          data: { referralCode: makeReferralCode(name) },
          select: { referralCode: true },
        });
        return referralCode!;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    void branchId;
    return null;
  }

  /** A refund takes back the points / cashback the refunded share earned. */
  async onRefund(
    tx: Prisma.TransactionClient,
    input: { branchId: string; orderId: string; customerId: string; fraction: number },
  ) {
    const f = Math.min(1, Math.max(0, input.fraction));
    if (f <= 0) return;
    const earned = await tx.loyaltyTransaction.findMany({
      where: { orderId: input.orderId, customerId: input.customerId, type: { in: ['EARN', 'CASHBACK'] } },
    });
    const points = Math.floor(earned.reduce((s, r) => s + Math.max(0, r.points), 0) * f);
    const cash = round2(earned.reduce((s, r) => s + Number(r.amount), 0) * f);
    if (points > 0) {
      const c = await tx.customer.findUniqueOrThrow({
        where: { id: input.customerId },
        select: { loyaltyPoints: true },
      });
      const take = Math.min(points, c.loyaltyPoints);
      if (take > 0) {
        await tx.customer.update({
          where: { id: input.customerId },
          data: { loyaltyPoints: { decrement: take } },
        });
        await this.spendFifo(tx, input.customerId, take);
        await tx.loyaltyTransaction.create({
          data: {
            branchId: input.branchId,
            customerId: input.customerId,
            type: 'REVERSAL',
            points: -take,
            orderId: input.orderId,
            note: 'Refund',
          },
        });
      }
    }
    if (cash > 0) {
      const c = await tx.customer.findUniqueOrThrow({
        where: { id: input.customerId },
        select: { walletBalance: true },
      });
      const take = round2(Math.min(cash, Number(c.walletBalance)));
      if (take > 0) {
        await tx.customer.update({
          where: { id: input.customerId },
          data: { walletBalance: { decrement: take } },
        });
        await tx.loyaltyTransaction.create({
          data: {
            branchId: input.branchId,
            customerId: input.customerId,
            type: 'REVERSAL',
            amount: -take,
            orderId: input.orderId,
            note: 'Refund (cashback)',
          },
        });
      }
    }
  }

  /** Manual +/- points by staff, with a reason. */
  async adjust(branchId: string, customerId: string, dto: LoyaltyAdjustDto, userId: string) {
    const c = await this.prisma.customer.findFirst({
      where: { id: customerId, branchId },
      select: { loyaltyPoints: true },
    });
    if (!c) throw new NotFoundException('Customer not found');
    if (dto.points === 0) throw new BadRequestException('Enter points to add or remove');
    await this.prisma.$transaction(async (tx) => {
      if (dto.points > 0) {
        const program = await this.program(branchId, tx);
        await this.grant(tx, {
          branchId,
          customerId,
          type: 'ADJUST',
          points: dto.points,
          note: dto.note,
          userId,
          expiresAt: program.expiryDays
            ? new Date(Date.now() + program.expiryDays * DAY)
            : null,
        });
      } else {
        const take = -dto.points;
        const { count } = await tx.customer.updateMany({
          where: { id: customerId, loyaltyPoints: { gte: take } },
          data: { loyaltyPoints: { decrement: take } },
        });
        if (!count) {
          throw new BadRequestException(`The customer has only ${c.loyaltyPoints} points`);
        }
        await this.spendFifo(tx, customerId, take);
        await tx.loyaltyTransaction.create({
          data: {
            branchId,
            customerId,
            type: 'ADJUST',
            points: dto.points,
            note: dto.note,
            createdById: userId,
          },
        });
      }
    });
    return this.member(branchId, customerId);
  }

  // -------------------------------------------------------------------------
  // Reading (dashboard, POS, storefront)
  // -------------------------------------------------------------------------

  /** One member: balance, tier, progress, history — for the POS and the storefront. */
  async member(branchId: string, customerId: string) {
    const c = await this.prisma.customer.findFirst({
      where: { id: customerId, branchId },
    });
    if (!c) throw new NotFoundException('Customer not found');
    const [program, tiers, rewards, history] = await Promise.all([
      this.program(branchId),
      this.tiers(branchId),
      this.rewards(branchId, true),
      this.prisma.loyaltyTransaction.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    const stats = { lifetimeSpend: Number(c.lifetimeSpend), visitCount: c.visitCount };
    const referralCode =
      c.referralCode ?? (await this.ensureReferralCode(c.id, branchId, c.name));
    const soon = await this.prisma.loyaltyTransaction.aggregate({
      where: {
        customerId,
        remaining: { gt: 0 },
        expiresAt: { gt: new Date(), lt: new Date(Date.now() + 30 * DAY) },
      },
      _sum: { remaining: true },
    });
    return {
      customer: {
        id: c.id,
        name: c.name,
        phone: c.phone,
        points: c.loyaltyPoints,
        wallet: Number(c.walletBalance),
        lifetimeSpend: stats.lifetimeSpend,
        visitCount: c.visitCount,
        lastVisitAt: c.lastVisitAt,
        referralCode,
        birthday: c.birthday,
        anniversary: c.anniversary,
      },
      program: {
        enabled: program.enabled,
        name: program.name,
        mode: program.mode,
        pointValue: program.pointValue,
        earnPerCurrency: program.earnPerCurrency,
        cashbackPercent: program.cashbackPercent,
        minPointsToRedeem: program.minPointsToRedeem,
        maxRedeemPercent: program.maxRedeemPercent,
        referrerBonus: program.referrerBonus,
        refereeBonus: program.refereeBonus,
      },
      pointsWorth: round2(c.loyaltyPoints * program.pointValue),
      expiringSoon: soon._sum.remaining ?? 0,
      tier: tierFor(tiers, stats),
      next: nextTier(tiers, stats),
      rewards: rewards.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        pointsCost: r.pointsCost,
        value: Number(r.value),
        imageUrl: r.imageUrl,
        affordable: c.loyaltyPoints >= r.pointsCost,
      })),
      history: history.map((h) => ({
        id: h.id,
        type: h.type,
        points: h.points,
        amount: Number(h.amount),
        note: h.note,
        orderId: h.orderId,
        expiresAt: h.expiresAt,
        createdAt: h.createdAt,
      })),
    };
  }

  /** Most points a bill can take, for the POS "use max" button. */
  async maxForBill(branchId: string, balance: number, billAmount: number) {
    return maxRedeemable(await this.program(branchId), { balance, billAmount });
  }

  /** Members list with tier, for the owner's dashboard. */
  async members(
    branchId: string,
    q: { search?: string; tier?: string; sort?: string; take?: number },
  ) {
    const tiers = await this.tiers(branchId);
    const rows = await this.prisma.customer.findMany({
      where: {
        branchId,
        ...(q.search
          ? {
              OR: [
                { name: { contains: q.search, mode: 'insensitive' } },
                { phone: { contains: q.search } },
                { referralCode: { contains: q.search.toUpperCase() } },
              ],
            }
          : {}),
      },
      orderBy:
        q.sort === 'spend'
          ? { lifetimeSpend: 'desc' }
          : q.sort === 'visits'
            ? { visitCount: 'desc' }
            : q.sort === 'recent'
              ? { lastVisitAt: { sort: 'desc', nulls: 'last' } }
              : { loyaltyPoints: 'desc' },
      take: Math.min(q.take ?? 200, 1000),
      select: {
        id: true,
        name: true,
        phone: true,
        loyaltyPoints: true,
        walletBalance: true,
        lifetimeSpend: true,
        visitCount: true,
        lastVisitAt: true,
        referralCode: true,
        birthday: true,
        createdAt: true,
        _count: { select: { referrals: true } },
      },
    });
    const list = rows.map((c) => {
      const tier = tierFor(tiers, {
        lifetimeSpend: Number(c.lifetimeSpend),
        visitCount: c.visitCount,
      });
      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        points: c.loyaltyPoints,
        wallet: Number(c.walletBalance),
        lifetimeSpend: Number(c.lifetimeSpend),
        visitCount: c.visitCount,
        lastVisitAt: c.lastVisitAt,
        referralCode: c.referralCode,
        referrals: c._count.referrals,
        birthday: c.birthday,
        joinedAt: c.createdAt,
        tier: tier ? { id: tier.id, name: tier.name, color: tier.color } : null,
      };
    });
    return q.tier ? list.filter((m) => m.tier?.id === q.tier) : list;
  }

  /** Headline numbers and trends for the dashboard. */
  async overview(branchId: string, days = 30) {
    const since = new Date(Date.now() - days * DAY);
    const [program, tiers, members, active, byType, liability, orders, repeat, topReferrers] =
      await Promise.all([
        this.program(branchId),
        this.tiers(branchId),
        this.prisma.customer.count({ where: { branchId } }),
        this.prisma.customer.count({ where: { branchId, lastVisitAt: { gte: since } } }),
        this.prisma.loyaltyTransaction.groupBy({
          by: ['type'],
          where: { branchId, createdAt: { gte: since } },
          _sum: { points: true, amount: true },
          _count: { _all: true },
        }),
        this.prisma.customer.aggregate({
          where: { branchId },
          _sum: { loyaltyPoints: true, walletBalance: true },
        }),
        this.prisma.order.aggregate({
          where: { branchId, status: 'PAID', billedAt: { gte: since } },
          _count: { _all: true },
          _sum: { totalAmount: true, loyaltyDiscountAmount: true },
        }),
        this.prisma.order.aggregate({
          where: {
            branchId,
            status: 'PAID',
            billedAt: { gte: since },
            customer: { visitCount: { gte: 2 } },
          },
          _count: { _all: true },
          _sum: { totalAmount: true },
        }),
        this.prisma.customer.findMany({
          where: { branchId, referrals: { some: {} } },
          select: { id: true, name: true, phone: true, _count: { select: { referrals: true } } },
          orderBy: { referrals: { _count: 'desc' } },
          take: 5,
        }),
      ]);
    const sum = (t: string) => byType.find((b) => b.type === t);
    const memberOrders = await this.prisma.order.aggregate({
      where: { branchId, status: 'PAID', billedAt: { gte: since }, customerId: { not: null } },
      _count: { _all: true },
      _sum: { totalAmount: true },
    });
    const tierCounts = await this.members(branchId, { take: 1000 }).then((list) => {
      const counts = new Map<string, number>();
      for (const m of list) counts.set(m.tier?.id ?? 'none', (counts.get(m.tier?.id ?? 'none') ?? 0) + 1);
      return counts;
    });
    const daily = await this.prisma.$queryRaw<
      { day: Date; earned: bigint | null; redeemed: bigint | null }[]
    >`SELECT date_trunc('day', "createdAt") AS day,
             SUM(CASE WHEN points > 0 THEN points ELSE 0 END) AS earned,
             SUM(CASE WHEN type = 'REDEEM' THEN -points ELSE 0 END) AS redeemed
        FROM loyalty_transactions
       WHERE "branchId" = ${branchId} AND "createdAt" >= ${since}
       GROUP BY 1 ORDER BY 1`;
    return {
      program,
      days,
      members,
      activeMembers: active,
      pointsOutstanding: liability._sum.loyaltyPoints ?? 0,
      pointsLiability: round2((liability._sum.loyaltyPoints ?? 0) * program.pointValue),
      walletOutstanding: Number(liability._sum.walletBalance ?? 0),
      earned: Number(sum('EARN')?._sum.points ?? 0),
      bonuses:
        Number(sum('BONUS')?._sum.points ?? 0) + Number(sum('REFERRAL')?._sum.points ?? 0),
      redeemed: -Number(sum('REDEEM')?._sum.points ?? 0),
      redemptions: sum('REDEEM')?._count._all ?? 0,
      expired: -Number(sum('EXPIRE')?._sum.points ?? 0),
      cashbackGiven: Number(sum('CASHBACK')?._sum.amount ?? 0),
      discountGiven: Number(orders._sum.loyaltyDiscountAmount ?? 0),
      sales: Number(orders._sum.totalAmount ?? 0),
      orders: orders._count._all,
      memberSales: Number(memberOrders._sum.totalAmount ?? 0),
      memberOrders: memberOrders._count._all,
      repeatSales: Number(repeat._sum.totalAmount ?? 0),
      repeatOrders: repeat._count._all,
      tiers: [
        ...tiers.map((t) => ({ id: t.id, name: t.name, color: t.color, members: tierCounts.get(t.id) ?? 0 })),
        ...(tierCounts.get('none') ? [{ id: 'none', name: 'No tier', color: 'gray', members: tierCounts.get('none')! }] : []),
      ],
      topReferrers: topReferrers.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        referrals: r._count.referrals,
      })),
      daily: daily.map((d) => ({
        day: d.day.toISOString().slice(0, 10),
        earned: Number(d.earned ?? 0),
        redeemed: Number(d.redeemed ?? 0),
      })),
    };
  }

  /** Latest ledger rows for the branch (activity feed). */
  async activity(branchId: string, take = 100) {
    const rows = await this.prisma.loyaltyTransaction.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 500),
      include: { customer: { select: { id: true, name: true, phone: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      points: r.points,
      amount: Number(r.amount),
      note: r.note,
      orderId: r.orderId,
      createdAt: r.createdAt,
      customer: r.customer,
    }));
  }

  // -------------------------------------------------------------------------
  // Daily: birthdays, anniversaries, expiry
  // -------------------------------------------------------------------------

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async daily() {
    try {
      const n = await this.runDaily(new Date());
      if (n.bonuses || n.expired) this.log.log(`loyalty daily: ${JSON.stringify(n)}`);
    } catch (e) {
      this.log.error(`loyalty daily failed: ${(e as Error).message}`);
    }
  }

  async runDaily(now: Date) {
    let bonuses = 0;
    let expired = 0;
    const programs = await this.prisma.loyaltyProgram.findMany({
      where: { enabled: true, OR: [{ birthdayBonus: { gt: 0 } }, { anniversaryBonus: { gt: 0 } }] },
      include: { branch: { select: { restaurant: { select: { timezone: true } } } } },
    });
    for (const p of programs) {
      const ymd = localDate(now, p.branch.restaurant.timezone || 'Asia/Kolkata');
      const [y, m, d] = ymd.split('-').map(Number);
      const customers = await this.prisma.customer.findMany({
        where: {
          branchId: p.branchId,
          OR: [{ birthday: { not: null } }, { anniversary: { not: null } }],
        },
        select: { id: true, birthday: true, anniversary: true },
      });
      const expiresAt = p.expiryDays ? new Date(now.getTime() + p.expiryDays * DAY) : null;
      for (const c of customers) {
        if (p.birthdayBonus > 0 && isSameDayMonth(c.birthday, { month: m, day: d })) {
          bonuses += await this.grant(this.prisma, {
            branchId: p.branchId,
            customerId: c.id,
            type: 'BONUS',
            points: p.birthdayBonus,
            key: `birthday:${y}`,
            note: 'Happy birthday!',
            expiresAt,
          });
        }
        if (p.anniversaryBonus > 0 && isSameDayMonth(c.anniversary, { month: m, day: d })) {
          bonuses += await this.grant(this.prisma, {
            branchId: p.branchId,
            customerId: c.id,
            type: 'BONUS',
            points: p.anniversaryBonus,
            key: `anniversary:${y}`,
            note: 'Happy anniversary!',
            expiresAt,
          });
        }
      }
    }
    // Expiry: whatever is left of a lapsed earn row goes.
    const lapsed = await this.prisma.loyaltyTransaction.findMany({
      where: { remaining: { gt: 0 }, expiresAt: { lte: now } },
      take: 5000,
    });
    for (const row of lapsed) {
      await this.prisma.$transaction(async (tx) => {
        const fresh = await tx.loyaltyTransaction.findUnique({ where: { id: row.id } });
        if (!fresh || fresh.remaining <= 0) return;
        const c = await tx.customer.findUniqueOrThrow({
          where: { id: row.customerId },
          select: { loyaltyPoints: true },
        });
        const take = Math.min(fresh.remaining, c.loyaltyPoints);
        await tx.loyaltyTransaction.update({ where: { id: row.id }, data: { remaining: 0 } });
        if (take <= 0) return;
        await tx.customer.update({
          where: { id: row.customerId },
          data: { loyaltyPoints: { decrement: take } },
        });
        await tx.loyaltyTransaction.create({
          data: {
            branchId: row.branchId,
            customerId: row.customerId,
            type: 'EXPIRE',
            points: -take,
            note: 'Points expired',
          },
        });
        expired += take;
      });
    }
    return { bonuses, expired };
  }

  /** Best-effort WhatsApp note after a bill earns / spends points. */
  async notify(branchId: string, customerId: string, text: (name: string, balance: number, programName: string) => string) {
    try {
      const program = await this.program(branchId);
      if (!program.notifyWhatsApp || !this.wallet) return;
      const c = await this.prisma.customer.findUnique({
        where: { id: customerId },
        select: { name: true, phone: true, loyaltyPoints: true, branch: { select: { restaurantId: true } } },
      });
      if (!c?.phone) return;
      await this.wallet.sendCustomerText(
        c.branch.restaurantId,
        c.phone,
        text(c.name ?? '', c.loyaltyPoints, program.name),
        'Loyalty update',
      );
    } catch (e) {
      this.log.warn(`loyalty notify skipped: ${(e as Error).message}`);
    }
  }
}
