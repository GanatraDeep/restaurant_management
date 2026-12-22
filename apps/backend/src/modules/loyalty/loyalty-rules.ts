/**
 * Pure loyalty rules (no database), shared by checkout, the storefront and
 * the owner's dashboard so every place works the figures out the same way.
 */

export type ProgramRules = {
  enabled: boolean;
  mode: 'POINTS' | 'CASHBACK';
  earnPerCurrency: number;
  pointValue: number;
  cashbackPercent: number;
  minBillToEarn: number;
  earnOn: string[];
  minPointsToRedeem: number;
  maxRedeemPercent: number;
  expiryDays: number | null;
};

export type TierRule = {
  id: string;
  name: string;
  minSpend: number;
  minVisits: number;
  earnMultiplier: number;
  color: string;
  perks?: string | null;
  sortOrder: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Order type as the program sees it (storefront orders are their own kind). */
export function earnKind(order: { type: string; fromStorefront?: boolean }) {
  return order.fromStorefront ? 'STOREFRONT' : order.type;
}

/**
 * The highest tier a customer has reached: a tier is reached on lifetime
 * spend OR visits, whichever comes first (a tier with both at 0 is the
 * entry tier everybody starts in).
 */
export function tierFor<T extends TierRule>(
  tiers: T[],
  stats: { lifetimeSpend: number; visitCount: number },
): T | null {
  const reached = tiers.filter(
    (t) =>
      (t.minSpend <= 0 && t.minVisits <= 0) ||
      (t.minSpend > 0 && stats.lifetimeSpend >= t.minSpend) ||
      (t.minVisits > 0 && stats.visitCount >= t.minVisits),
  );
  if (!reached.length) return null;
  return reached.reduce((best, t) =>
    t.minSpend > best.minSpend ||
    (t.minSpend === best.minSpend && t.minVisits > best.minVisits) ||
    (t.minSpend === best.minSpend &&
      t.minVisits === best.minVisits &&
      t.sortOrder > best.sortOrder)
      ? t
      : best,
  );
}

/** The next tier up and what is still needed to reach it. */
export function nextTier<T extends TierRule>(
  tiers: T[],
  stats: { lifetimeSpend: number; visitCount: number },
) {
  const current = tierFor(tiers, stats);
  const above = tiers
    .filter((t) => t !== current && (t.minSpend > (current?.minSpend ?? -1)))
    .sort((a, b) => a.minSpend - b.minSpend);
  const next = above[0];
  if (!next) return null;
  return {
    tier: next,
    spendNeeded:
      next.minSpend > 0 ? round2(Math.max(0, next.minSpend - stats.lifetimeSpend)) : null,
    visitsNeeded:
      next.minVisits > 0 ? Math.max(0, next.minVisits - stats.visitCount) : null,
  };
}

/** What a paid bill earns: points (POINTS) or a wallet amount (CASHBACK). */
export function earnFor(
  program: ProgramRules,
  input: { netSpend: number; kind: string; multiplier?: number },
): { points: number; cashback: number } {
  const none = { points: 0, cashback: 0 };
  if (!program.enabled) return none;
  if (!program.earnOn.includes(input.kind)) return none;
  if (input.netSpend <= 0 || input.netSpend < program.minBillToEarn) return none;
  const mult = input.multiplier && input.multiplier > 0 ? input.multiplier : 1;
  if (program.mode === 'CASHBACK') {
    return {
      points: 0,
      cashback: round2((input.netSpend * program.cashbackPercent * mult) / 100),
    };
  }
  if (program.earnPerCurrency <= 0) return none;
  return {
    points: Math.floor((input.netSpend / program.earnPerCurrency) * mult),
    cashback: 0,
  };
}

/**
 * How many points may be used on a bill: at least `minPointsToRedeem`,
 * no more than the balance, and worth no more than `maxRedeemPercent` of
 * the bill. Throws a readable message when the request isn't allowed.
 */
export function checkRedeem(
  program: ProgramRules,
  input: { points: number; balance: number; billAmount: number },
): { points: number; amount: number } {
  if (input.points <= 0) return { points: 0, amount: 0 };
  if (!program.enabled) throw new Error('The loyalty program is turned off');
  if (program.mode === 'CASHBACK') {
    throw new Error(
      'This program gives cashback to the wallet — pay with store credit instead of points',
    );
  }
  if (input.points < program.minPointsToRedeem) {
    throw new Error(`At least ${program.minPointsToRedeem} points are needed to redeem`);
  }
  if (input.points > input.balance) {
    throw new Error(`Customer only has ${input.balance} loyalty points available`);
  }
  const amount = round2(input.points * program.pointValue);
  const cap = round2((Math.max(0, input.billAmount) * program.maxRedeemPercent) / 100);
  if (amount > cap + 0.001) {
    const maxPoints = program.pointValue > 0 ? Math.floor(cap / program.pointValue) : 0;
    throw new Error(
      `Points can pay for up to ${program.maxRedeemPercent}% of this bill (${maxPoints} points)`,
    );
  }
  return { points: input.points, amount };
}

/** Most points usable on a bill of this amount, for the cashier / storefront. */
export function maxRedeemable(
  program: ProgramRules,
  input: { balance: number; billAmount: number },
) {
  if (!program.enabled || program.mode !== 'POINTS' || program.pointValue <= 0) return 0;
  const cap = (Math.max(0, input.billAmount) * program.maxRedeemPercent) / 100;
  const points = Math.min(input.balance, Math.floor(cap / program.pointValue + 1e-9));
  return points >= program.minPointsToRedeem ? points : 0;
}

/**
 * Spends `points` from earn rows oldest-first. Returns the new `remaining`
 * per row id (rows not listed are unchanged).
 */
export function consumeFifo(
  rows: { id: string; remaining: number }[],
  points: number,
): Map<string, number> {
  const out = new Map<string, number>();
  let left = points;
  for (const r of rows) {
    if (left <= 0) break;
    if (r.remaining <= 0) continue;
    const take = Math.min(r.remaining, left);
    out.set(r.id, r.remaining - take);
    left -= take;
  }
  return out;
}

/** A short, readable referral code from a name: "RIYA4K7Q". */
export function makeReferralCode(name: string | null | undefined, rand = Math.random) {
  const base =
    (name ?? '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 4) || 'FRND';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tail = '';
  for (let i = 0; i < 4; i++) tail += alphabet[Math.floor(rand() * alphabet.length)];
  return base + tail;
}

/** True when today (in the branch's calendar) is the day-month of `date`. */
export function isSameDayMonth(date: Date | null | undefined, today: { month: number; day: number }) {
  if (!date) return false;
  return date.getUTCMonth() + 1 === today.month && date.getUTCDate() === today.day;
}
