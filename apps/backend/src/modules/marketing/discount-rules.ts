// The discount engine's rules, as pure functions so every case can be tested
// without a database. A rule picks which lines of the bill it touches (whole
// bill, some categories, some items, minus exclusions), checks who and when it
// is for, then works out a PERCENT / FLAT / buy-X-get-Y amount on those lines.

import { round2 } from './discounts';

export type RuleKind = 'PERCENT' | 'FLAT' | 'BUY_X_GET_Y';
export type RuleScope = 'BILL' | 'CATEGORIES' | 'ITEMS';
export type RuleAudience =
  'ALL' | 'NEW_CUSTOMERS' | 'RETURNING' | 'MEMBERS' | 'TIERS' | 'CUSTOMERS';

export interface DiscountRuleInput {
  id: string;
  name: string;
  isActive: boolean;
  trigger: 'AUTOMATIC' | 'CODE';
  code: string | null;
  kind: RuleKind;
  value: number;
  maxDiscount: number | null;
  buyQty: number | null;
  getQty: number | null;
  scope: RuleScope;
  categoryIds: string[];
  menuItemIds: string[];
  excludeMenuItemIds: string[];
  audience: RuleAudience;
  tierIds: string[];
  customerIds: string[];
  orderSources: string[];
  validFrom: Date | null;
  validUntil: Date | null;
  daysOfWeek: number[];
  startMinute: number | null;
  endMinute: number | null;
  minOrderAmount: number;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  stackable: boolean;
}

export interface RuleLine {
  menuItemId: string | null;
  categoryId: string | null;
  quantity: number;
  /** Tax-inclusive total for the line (unit price × quantity). */
  lineTotal: number;
}

export interface RuleContext {
  lines: RuleLine[];
  subtotal: number;
  /** Order type plus "STOREFRONT" for storefront orders. */
  sources: string[];
  customer: {
    id: string;
    /** Paid visits before this bill. */
    visits: number;
    tierId: string | null;
    /** Times this customer already used the rule being checked. */
    usesOf: (ruleId: string) => number;
  } | null;
  now: Date;
  /** Local day (0 = Sunday) and minute since midnight in the branch's zone. */
  day: number;
  minute: number;
}

export type RuleResult =
  | { ok: true; amount: number; eligibleSubtotal: number }
  | { ok: false; reason: string };

/** Lines the rule's scope covers. */
export function eligibleLines(rule: DiscountRuleInput, lines: RuleLine[]) {
  const excluded = new Set(rule.excludeMenuItemIds);
  const cats = new Set(rule.categoryIds);
  const items = new Set(rule.menuItemIds);
  return lines.filter((l) => {
    if (l.menuItemId && excluded.has(l.menuItemId)) return false;
    if (rule.scope === 'CATEGORIES')
      return !!l.categoryId && cats.has(l.categoryId);
    if (rule.scope === 'ITEMS')
      return !!l.menuItemId && items.has(l.menuItemId);
    return true;
  });
}

/**
 * Buy X get Y: in every group of X+Y eligible units the Y cheapest are
 * discounted by `percent` (100 = free). Units are priced from their lines.
 */
export function buyXGetYAmount(
  lines: RuleLine[],
  buy: number,
  get: number,
  percent: number,
): number {
  if (buy < 1 || get < 1) return 0;
  const units: number[] = [];
  for (const l of lines) {
    if (l.quantity <= 0) continue;
    const unit = l.lineTotal / l.quantity;
    for (let i = 0; i < l.quantity; i++) units.push(unit);
  }
  const free = Math.floor(units.length / (buy + get)) * get;
  if (!free) return 0;
  units.sort((a, b) => a - b);
  const total = units.slice(0, free).reduce((s, u) => s + u, 0);
  return round2((total * Math.min(Math.max(percent, 0), 100)) / 100);
}

function inWindow(rule: DiscountRuleInput, day: number, minute: number) {
  if (rule.daysOfWeek.length && !rule.daysOfWeek.includes(day)) return false;
  if (rule.startMinute == null || rule.endMinute == null) return true;
  if (rule.startMinute <= rule.endMinute)
    return minute >= rule.startMinute && minute < rule.endMinute;
  // Overnight window, e.g. 22:00–02:00.
  return minute >= rule.startMinute || minute < rule.endMinute;
}

/** Why a customer is or is not in the rule's audience. */
function audienceReason(
  rule: DiscountRuleInput,
  ctx: RuleContext,
): string | null {
  const c = ctx.customer;
  switch (rule.audience) {
    case 'ALL':
      return null;
    case 'NEW_CUSTOMERS':
      if (!c) return 'Add the customer to use this offer (new customers only)';
      return c.visits === 0 ? null : 'This offer is for first orders only';
    case 'RETURNING':
      if (!c) return 'Add the customer to use this offer (returning customers)';
      return c.visits > 0 ? null : 'This offer is for returning customers';
    case 'MEMBERS':
      return c ? null : 'This offer is for signed-in / registered customers';
    case 'TIERS':
      if (!c) return 'Add the customer to use this offer (loyalty tiers)';
      return c.tierId && rule.tierIds.includes(c.tierId)
        ? null
        : 'This offer is for selected loyalty tiers';
    case 'CUSTOMERS':
      return c && rule.customerIds.includes(c.id)
        ? null
        : 'This offer is for selected customers only';
  }
}

/** Does the rule apply to this bill, and how much does it take off? */
export function evaluateRule(
  rule: DiscountRuleInput,
  ctx: RuleContext,
): RuleResult {
  if (!rule.isActive) return { ok: false, reason: 'This offer is not active' };
  if (rule.validFrom && ctx.now < rule.validFrom)
    return { ok: false, reason: 'This offer has not started yet' };
  if (rule.validUntil && ctx.now > rule.validUntil)
    return { ok: false, reason: 'This offer has ended' };
  if (!inWindow(rule, ctx.day, ctx.minute))
    return { ok: false, reason: 'This offer is not valid at this time' };
  if (rule.usageLimit != null && rule.usedCount >= rule.usageLimit)
    return { ok: false, reason: 'This offer has been fully used' };
  if (
    rule.orderSources.length &&
    !ctx.sources.some((s) => rule.orderSources.includes(s))
  )
    return {
      ok: false,
      reason: 'This offer is not valid for this kind of order',
    };
  const who = audienceReason(rule, ctx);
  if (who) return { ok: false, reason: who };
  if (
    rule.perCustomerLimit != null &&
    ctx.customer &&
    ctx.customer.usesOf(rule.id) >= rule.perCustomerLimit
  )
    return { ok: false, reason: 'This customer has already used this offer' };
  if (ctx.subtotal < rule.minOrderAmount)
    return {
      ok: false,
      reason: `Minimum order for this offer is ${rule.minOrderAmount}`,
    };

  const lines = eligibleLines(rule, ctx.lines);
  const eligibleSubtotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  if (eligibleSubtotal <= 0)
    return {
      ok: false,
      reason: 'Nothing on this bill qualifies for this offer',
    };

  let amount: number;
  if (rule.kind === 'BUY_X_GET_Y') {
    amount = buyXGetYAmount(
      lines,
      rule.buyQty ?? 0,
      rule.getQty ?? 0,
      rule.value || 100,
    );
    if (!amount)
      return {
        ok: false,
        reason: `Add ${(rule.buyQty ?? 0) + (rule.getQty ?? 0)} qualifying items to use this offer`,
      };
  } else if (rule.kind === 'PERCENT') {
    amount = (eligibleSubtotal * rule.value) / 100;
  } else {
    amount = rule.value;
  }
  if (rule.maxDiscount != null) amount = Math.min(amount, rule.maxDiscount);
  amount = round2(Math.min(amount, eligibleSubtotal));
  return amount > 0
    ? { ok: true, amount, eligibleSubtotal }
    : { ok: false, reason: 'This offer gives no discount on this bill' };
}

export interface Candidate {
  amount: number;
  label: string;
  stackable: boolean;
  ruleId?: string;
}

/**
 * Picks what goes on the bill: the single best non-stackable discount, plus
 * every stackable rule on top, never more than the subtotal in all. A code
 * the guest typed wins a tie against an automatic offer (it is listed first).
 */
export function combineDiscounts(candidates: Candidate[], subtotal: number) {
  let best: Candidate | null = null;
  for (const c of candidates)
    if (!c.stackable && c.amount > 0 && (!best || c.amount > best.amount))
      best = c;
  const chosen = [
    ...(best ? [best] : []),
    ...candidates.filter((c) => c.stackable && c.amount > 0),
  ];
  let left = subtotal;
  const applied: Candidate[] = [];
  for (const c of chosen) {
    if (left <= 0) break;
    const amount = round2(Math.min(c.amount, left));
    left = round2(left - amount);
    applied.push({ ...c, amount });
  }
  return { applied, amount: round2(subtotal - left) };
}

/** Short customer-facing text for a rule, e.g. "20% off Desserts". */
export function describeRule(
  rule: Pick<
    DiscountRuleInput,
    'kind' | 'value' | 'maxDiscount' | 'buyQty' | 'getQty' | 'minOrderAmount'
  >,
  on: string,
): string {
  const min = rule.minOrderAmount > 0 ? ` above ₹${rule.minOrderAmount}` : '';
  const where = on ? ` ${on}` : '';
  if (rule.kind === 'BUY_X_GET_Y') {
    const off =
      !rule.value || rule.value >= 100 ? 'free' : `at ${rule.value}% off`;
    return `Buy ${rule.buyQty} get ${rule.getQty} ${off}${where}`;
  }
  const what =
    rule.kind === 'PERCENT' ? `${rule.value}% off` : `₹${rule.value} off`;
  const cap =
    rule.kind === 'PERCENT' && rule.maxDiscount
      ? ` (up to ₹${rule.maxDiscount})`
      : '';
  return `${what}${where}${min}${cap}`;
}
