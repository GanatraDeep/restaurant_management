import {
  buyXGetYAmount,
  combineDiscounts,
  describeRule,
  evaluateRule,
  type DiscountRuleInput,
  type RuleContext,
} from './discount-rules';

const rule = (over: Partial<DiscountRuleInput> = {}): DiscountRuleInput => ({
  id: 'r1',
  name: 'Opening offer',
  isActive: true,
  trigger: 'AUTOMATIC',
  code: null,
  kind: 'PERCENT',
  value: 20,
  maxDiscount: null,
  buyQty: null,
  getQty: null,
  scope: 'BILL',
  categoryIds: [],
  menuItemIds: [],
  excludeMenuItemIds: [],
  audience: 'ALL',
  tierIds: [],
  customerIds: [],
  orderSources: [],
  validFrom: null,
  validUntil: null,
  daysOfWeek: [],
  startMinute: null,
  endMinute: null,
  minOrderAmount: 0,
  usageLimit: null,
  usedCount: 0,
  perCustomerLimit: null,
  stackable: false,
  ...over,
});

// Pizza 2 × 300 (cat-pizza), Coke 1 × 60 (cat-drinks), Brownie 1 × 140 (cat-dessert)
const ctx = (over: Partial<RuleContext> = {}): RuleContext => ({
  lines: [
    {
      menuItemId: 'pizza',
      categoryId: 'cat-pizza',
      quantity: 2,
      lineTotal: 600,
    },
    {
      menuItemId: 'coke',
      categoryId: 'cat-drinks',
      quantity: 1,
      lineTotal: 60,
    },
    {
      menuItemId: 'brownie',
      categoryId: 'cat-dessert',
      quantity: 1,
      lineTotal: 140,
    },
  ],
  subtotal: 800,
  sources: ['DINE_IN'],
  customer: null,
  now: new Date('2026-12-11T12:00:00Z'),
  day: 5,
  minute: 13 * 60,
  ...over,
});

const amountOf = (r: ReturnType<typeof evaluateRule>) =>
  r.ok ? r.amount : r.reason;

describe('discount rules', () => {
  it('discounts the whole bill', () => {
    expect(amountOf(evaluateRule(rule(), ctx()))).toBe(160);
  });

  it('discounts only the chosen categories', () => {
    const r = rule({
      scope: 'CATEGORIES',
      categoryIds: ['cat-pizza', 'cat-dessert'],
    });
    expect(amountOf(evaluateRule(r, ctx()))).toBe(148); // 20% of 740
  });

  it('discounts only chosen items and honours exclusions', () => {
    expect(
      amountOf(
        evaluateRule(rule({ scope: 'ITEMS', menuItemIds: ['coke'] }), ctx()),
      ),
    ).toBe(12);
    expect(
      amountOf(evaluateRule(rule({ excludeMenuItemIds: ['pizza'] }), ctx())),
    ).toBe(40);
  });

  it('caps at maxDiscount and at what the lines are worth', () => {
    expect(amountOf(evaluateRule(rule({ maxDiscount: 50 }), ctx()))).toBe(50);
    const flat = rule({
      kind: 'FLAT',
      value: 100,
      scope: 'ITEMS',
      menuItemIds: ['coke'],
    });
    expect(amountOf(evaluateRule(flat, ctx()))).toBe(60);
  });

  it('says why nothing qualifies', () => {
    const r = rule({ scope: 'CATEGORIES', categoryIds: ['cat-biryani'] });
    expect(amountOf(evaluateRule(r, ctx()))).toMatch(/Nothing on this bill/);
  });

  it('buy X get Y gives the cheapest units free', () => {
    expect(buyXGetYAmount(ctx().lines, 2, 1, 100)).toBe(60); // 4 units → 1 free (coke)
    expect(buyXGetYAmount(ctx().lines, 1, 1, 50)).toBe(100); // 2 free: coke + brownie at 50%
    const r = rule({
      kind: 'BUY_X_GET_Y',
      value: 100,
      buyQty: 1,
      getQty: 1,
      scope: 'CATEGORIES',
      categoryIds: ['cat-pizza'],
    });
    expect(amountOf(evaluateRule(r, ctx()))).toBe(300);
    const few = rule({
      kind: 'BUY_X_GET_Y',
      value: 100,
      buyQty: 2,
      getQty: 1,
      scope: 'CATEGORIES',
      categoryIds: ['cat-pizza'],
    });
    expect(amountOf(evaluateRule(few, ctx()))).toMatch(
      /Add 3 qualifying items/,
    );
  });

  it('checks the audience', () => {
    const asha = { id: 'c1', visits: 0, tierId: null, usesOf: () => 0 };
    const newOnly = rule({ audience: 'NEW_CUSTOMERS' });
    expect(evaluateRule(newOnly, ctx()).ok).toBe(false);
    expect(evaluateRule(newOnly, ctx({ customer: asha })).ok).toBe(true);
    expect(
      evaluateRule(newOnly, ctx({ customer: { ...asha, visits: 3 } })).ok,
    ).toBe(false);
    expect(
      evaluateRule(
        rule({ audience: 'RETURNING' }),
        ctx({ customer: { ...asha, visits: 3 } }),
      ).ok,
    ).toBe(true);
    const gold = rule({ audience: 'TIERS', tierIds: ['gold'] });
    expect(
      evaluateRule(gold, ctx({ customer: { ...asha, tierId: 'silver' } })).ok,
    ).toBe(false);
    expect(
      evaluateRule(gold, ctx({ customer: { ...asha, tierId: 'gold' } })).ok,
    ).toBe(true);
    const vip = rule({ audience: 'CUSTOMERS', customerIds: ['c1'] });
    expect(evaluateRule(vip, ctx({ customer: asha })).ok).toBe(true);
    expect(evaluateRule(vip, ctx({ customer: { ...asha, id: 'c2' } })).ok).toBe(
      false,
    );
    expect(evaluateRule(rule({ audience: 'MEMBERS' }), ctx()).ok).toBe(false);
  });

  it('checks order type / storefront, dates, days, hours and limits', () => {
    const online = rule({ orderSources: ['STOREFRONT'] });
    expect(evaluateRule(online, ctx()).ok).toBe(false);
    expect(
      evaluateRule(online, ctx({ sources: ['DELIVERY', 'STOREFRONT'] })).ok,
    ).toBe(true);
    expect(
      evaluateRule(
        rule({ validUntil: new Date('2026-12-10T00:00:00Z') }),
        ctx(),
      ).ok,
    ).toBe(false);
    expect(
      evaluateRule(rule({ validFrom: new Date('2026-12-12T00:00:00Z') }), ctx())
        .ok,
    ).toBe(false);
    expect(evaluateRule(rule({ daysOfWeek: [0, 6] }), ctx()).ok).toBe(false);
    expect(
      evaluateRule(rule({ startMinute: 15 * 60, endMinute: 18 * 60 }), ctx())
        .ok,
    ).toBe(false);
    expect(
      evaluateRule(
        rule({ startMinute: 22 * 60, endMinute: 2 * 60 }),
        ctx({ minute: 60 }),
      ).ok,
    ).toBe(true);
    expect(evaluateRule(rule({ usageLimit: 5, usedCount: 5 }), ctx()).ok).toBe(
      false,
    );
    expect(evaluateRule(rule({ minOrderAmount: 1000 }), ctx()).ok).toBe(false);
    const once = rule({ perCustomerLimit: 1 });
    const used = { id: 'c1', visits: 2, tierId: null, usesOf: () => 1 };
    expect(evaluateRule(once, ctx({ customer: used })).ok).toBe(false);
    expect(evaluateRule(rule({ isActive: false }), ctx()).ok).toBe(false);
  });

  it('combines the best single offer with stackable ones, capped at the subtotal', () => {
    const r = combineDiscounts(
      [
        { amount: 80, label: 'Coupon', stackable: false },
        { amount: 100, label: 'Happy hour', stackable: false },
        { amount: 30, label: 'Gold perk', stackable: true },
      ],
      800,
    );
    expect(r.amount).toBe(130);
    expect(r.applied.map((a) => a.label)).toEqual(['Happy hour', 'Gold perk']);
    expect(
      combineDiscounts(
        [
          { amount: 90, label: 'a', stackable: false },
          { amount: 50, label: 'b', stackable: true },
        ],
        100,
      ).amount,
    ).toBe(100);
    // A tie keeps the first listed (the typed code).
    expect(
      combineDiscounts(
        [
          { amount: 50, label: 'code', stackable: false },
          { amount: 50, label: 'auto', stackable: false },
        ],
        500,
      ).applied[0].label,
    ).toBe('code');
  });

  it('describes a rule for customers', () => {
    expect(
      describeRule(
        {
          kind: 'PERCENT',
          value: 20,
          maxDiscount: 100,
          buyQty: null,
          getQty: null,
          minOrderAmount: 0,
        },
        'on Pizzas',
      ),
    ).toBe('20% off on Pizzas (up to ₹100)');
    expect(
      describeRule(
        {
          kind: 'BUY_X_GET_Y',
          value: 100,
          maxDiscount: null,
          buyQty: 1,
          getQty: 1,
          minOrderAmount: 0,
        },
        'on Pizzas',
      ),
    ).toBe('Buy 1 get 1 free on Pizzas');
  });
});
