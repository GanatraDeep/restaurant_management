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
} from './loyalty-rules';

const program = (over: Partial<ProgramRules> = {}): ProgramRules => ({
  enabled: true,
  mode: 'POINTS',
  earnPerCurrency: 100,
  pointValue: 1,
  cashbackPercent: 5,
  minBillToEarn: 0,
  earnOn: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'STOREFRONT'],
  minPointsToRedeem: 0,
  maxRedeemPercent: 100,
  expiryDays: null,
  ...over,
});

const tiers = [
  { id: 'b', name: 'Bronze', minSpend: 0, minVisits: 0, earnMultiplier: 1, color: 'bronze', sortOrder: 0 },
  { id: 's', name: 'Silver', minSpend: 5000, minVisits: 10, earnMultiplier: 1.25, color: 'silver', sortOrder: 1 },
  { id: 'g', name: 'Gold', minSpend: 20000, minVisits: 0, earnMultiplier: 1.5, color: 'gold', sortOrder: 2 },
];

describe('loyalty rules', () => {
  it('earns floor(net / earnPerCurrency) points with the tier multiplier', () => {
    expect(earnFor(program(), { netSpend: 950, kind: 'DINE_IN' })).toEqual({ points: 9, cashback: 0 });
    expect(earnFor(program(), { netSpend: 1000, kind: 'DINE_IN', multiplier: 1.5 })).toEqual({ points: 15, cashback: 0 });
  });

  it('earns nothing when off, below the minimum bill or for an excluded order type', () => {
    expect(earnFor(program({ enabled: false }), { netSpend: 1000, kind: 'DINE_IN' }).points).toBe(0);
    expect(earnFor(program({ minBillToEarn: 500 }), { netSpend: 499, kind: 'DINE_IN' }).points).toBe(0);
    expect(earnFor(program(), { netSpend: 1000, kind: 'KIOSK' }).points).toBe(0);
  });

  it('gives cashback in CASHBACK mode', () => {
    expect(earnFor(program({ mode: 'CASHBACK', cashbackPercent: 5 }), { netSpend: 999, kind: 'DINE_IN' })).toEqual({
      points: 0,
      cashback: 49.95,
    });
  });

  it('enforces minimum points, balance and the % of bill cap on redeem', () => {
    expect(checkRedeem(program(), { points: 50, balance: 100, billAmount: 500 })).toEqual({ points: 50, amount: 50 });
    expect(() => checkRedeem(program({ minPointsToRedeem: 100 }), { points: 50, balance: 500, billAmount: 500 })).toThrow(
      'At least 100',
    );
    expect(() => checkRedeem(program(), { points: 150, balance: 100, billAmount: 500 })).toThrow('only has 100');
    expect(() =>
      checkRedeem(program({ maxRedeemPercent: 20 }), { points: 150, balance: 500, billAmount: 500 }),
    ).toThrow('up to 20% of this bill (100 points)');
    expect(maxRedeemable(program({ maxRedeemPercent: 20, pointValue: 0.5 }), { balance: 1000, billAmount: 500 })).toBe(200);
  });

  it('picks the highest tier reached by spend or visits', () => {
    expect(tierFor(tiers, { lifetimeSpend: 100, visitCount: 1 })?.name).toBe('Bronze');
    expect(tierFor(tiers, { lifetimeSpend: 100, visitCount: 10 })?.name).toBe('Silver');
    expect(tierFor(tiers, { lifetimeSpend: 25000, visitCount: 1 })?.name).toBe('Gold');
    expect(nextTier(tiers, { lifetimeSpend: 6000, visitCount: 3 })).toMatchObject({
      tier: { name: 'Gold' },
      spendNeeded: 14000,
    });
  });

  it('spends oldest points first', () => {
    const out = consumeFifo(
      [
        { id: 'a', remaining: 30 },
        { id: 'b', remaining: 50 },
        { id: 'c', remaining: 10 },
      ],
      60,
    );
    expect([...out]).toEqual([
      ['a', 0],
      ['b', 20],
    ]);
  });

  it('makes readable referral codes and matches birthdays by day and month', () => {
    expect(makeReferralCode('Riya Shah', () => 0)).toBe('RIYAAAAA');
    expect(makeReferralCode(null, () => 0)).toBe('FRNDAAAA');
    expect(isSameDayMonth(new Date('1990-03-14T00:00:00Z'), { month: 3, day: 14 })).toBe(true);
    expect(isSameDayMonth(new Date('1990-03-14T00:00:00Z'), { month: 3, day: 15 })).toBe(false);
  });
});
