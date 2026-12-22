// Text and presets for the discount engine's owner screen. Pure, so it can be
// unit-tested with node --test.

import { DISCOUNT_RULE_SOURCES, type DiscountRuleInputDto } from "@nodedr-restaurant/types";

type DiscountRuleSource = (typeof DISCOUNT_RULE_SOURCES)[number];

export interface RuleLike {
  kind: "PERCENT" | "FLAT" | "BUY_X_GET_Y";
  value: number;
  maxDiscount: number | null;
  buyQty: number | null;
  getQty: number | null;
  scope: "BILL" | "CATEGORIES" | "ITEMS";
  categoryIds: string[];
  menuItemIds: string[];
  excludeMenuItemIds: string[];
  audience: "ALL" | "NEW_CUSTOMERS" | "RETURNING" | "MEMBERS" | "TIERS" | "CUSTOMERS";
  tierIds: string[];
  customerIds: string[];
  orderSources: string[];
  validFrom: string | null;
  validUntil: string | null;
  daysOfWeek: number[];
  startTime: string | null;
  endTime: string | null;
  minOrderAmount: number;
}

export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const SOURCE_LABELS: Record<string, string> = {
  DINE_IN: "Dine-in",
  TAKEAWAY: "Takeaway",
  DELIVERY: "Delivery",
  QR_ORDER: "Table QR",
  KIOSK: "Kiosk",
  PHONE: "Phone",
  STOREFRONT: "Online store",
};

export const AUDIENCE_LABELS: Record<RuleLike["audience"], string> = {
  ALL: "Everyone",
  NEW_CUSTOMERS: "First order only",
  RETURNING: "Returning customers",
  MEMBERS: "Registered customers",
  TIERS: "Loyalty tiers",
  CUSTOMERS: "Chosen customers",
};

const money = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

const list = (names: string[], max = 3) =>
  names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} +${names.length - max} more`;

/** "25% off", "₹100 off", "Buy 2 get 1 free". */
export function offerHeadline(r: Pick<RuleLike, "kind" | "value" | "maxDiscount" | "buyQty" | "getQty">) {
  if (r.kind === "BUY_X_GET_Y") {
    const off = !r.value || r.value >= 100 ? "free" : `at ${r.value}% off`;
    return `Buy ${r.buyQty ?? "?"} get ${r.getQty ?? "?"} ${off}`;
  }
  const base = r.kind === "PERCENT" ? `${r.value}% off` : `${money(r.value)} off`;
  return r.kind === "PERCENT" && r.maxDiscount ? `${base}, up to ${money(r.maxDiscount)}` : base;
}

/** What it applies to, by name. */
export function scopeText(r: RuleLike, names: Map<string, string>) {
  const pick = (ids: string[]) => list(ids.map((i) => names.get(i) ?? "removed item"));
  let s =
    r.scope === "CATEGORIES" ? pick(r.categoryIds) : r.scope === "ITEMS" ? pick(r.menuItemIds) : "Whole bill";
  if (r.excludeMenuItemIds.length) s += ` (except ${pick(r.excludeMenuItemIds)})`;
  return s;
}

/** When it runs: dates, days and hours. */
export function whenText(r: RuleLike, today = new Date()) {
  const parts: string[] = [];
  const d = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  if (r.validFrom && r.validUntil) parts.push(`${d(r.validFrom)} – ${d(r.validUntil)}`);
  else if (r.validUntil) parts.push(`until ${d(r.validUntil)}`);
  else if (r.validFrom && new Date(r.validFrom) > today) parts.push(`from ${d(r.validFrom)}`);
  if (r.daysOfWeek.length && r.daysOfWeek.length < 7) {
    const sorted = [...r.daysOfWeek].sort();
    const weekend = sorted.join() === "0,6";
    const weekdays = sorted.join() === "1,2,3,4,5";
    parts.push(weekend ? "Weekends" : weekdays ? "Weekdays" : sorted.map((x) => DAY_SHORT[x]).join(", "));
  }
  if (r.startTime && r.endTime) parts.push(`${r.startTime}–${r.endTime}`);
  return parts.length ? parts.join(" · ") : "Always";
}

/** Is the rule over (end date passed)? */
export function isExpired(r: Pick<RuleLike, "validUntil">, now = new Date()) {
  return !!r.validUntil && new Date(r.validUntil) < now;
}

export type RuleDraft = RuleLike & {
  name: string;
  description: string;
  trigger: "AUTOMATIC" | "CODE";
  code: string;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  stackable: boolean;
  showOnStore: boolean;
  isActive: boolean;
};

export const emptyDraft = (): RuleDraft => ({
  name: "",
  description: "",
  trigger: "AUTOMATIC",
  code: "",
  kind: "PERCENT",
  value: 10,
  maxDiscount: null,
  buyQty: 1,
  getQty: 1,
  scope: "BILL",
  categoryIds: [],
  menuItemIds: [],
  excludeMenuItemIds: [],
  audience: "ALL",
  tierIds: [],
  customerIds: [],
  orderSources: [],
  validFrom: null,
  validUntil: null,
  daysOfWeek: [],
  startTime: null,
  endTime: null,
  minOrderAmount: 0,
  usageLimit: null,
  perCustomerLimit: null,
  stackable: false,
  showOnStore: true,
  isActive: true,
});

const inDays = (n: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + n);
  d.setHours(23, 59, 0, 0);
  return d.toISOString();
};

export interface Preset {
  id: string;
  title: string;
  hint: string;
  build: (now?: Date) => Partial<RuleDraft>;
}

/** Starting points for common offers; the owner then picks categories etc. */
export const PRESETS: Preset[] = [
  {
    id: "opening",
    title: "Grand opening",
    hint: "% off chosen categories for everyone, for the first weeks",
    build: (now = new Date()) => ({
      name: "Grand opening offer",
      kind: "PERCENT",
      value: 20,
      scope: "CATEGORIES",
      validFrom: now.toISOString(),
      validUntil: inDays(14, now),
    }),
  },
  {
    id: "bogo",
    title: "Buy 1 get 1",
    hint: "Cheapest item free on chosen dishes",
    build: () => ({ name: "Buy 1 get 1", kind: "BUY_X_GET_Y", value: 100, buyQty: 1, getQty: 1, scope: "ITEMS" }),
  },
  {
    id: "first",
    title: "First order",
    hint: "Welcome discount for new customers, once each",
    build: () => ({
      name: "Welcome offer",
      kind: "PERCENT",
      value: 15,
      maxDiscount: 150,
      audience: "NEW_CUSTOMERS",
      perCustomerLimit: 1,
    }),
  },
  {
    id: "tier",
    title: "Loyalty perk",
    hint: "Extra discount for your top tier, on top of other offers",
    build: () => ({ name: "Member perk", kind: "PERCENT", value: 5, audience: "TIERS", stackable: true }),
  },
  {
    id: "online",
    title: "Online store only",
    hint: "Flat off above a minimum order on the storefront",
    build: () => ({ name: "Online exclusive", kind: "FLAT", value: 75, minOrderAmount: 499, orderSources: ["STOREFRONT"] }),
  },
  {
    id: "slow-hours",
    title: "Quiet hours",
    hint: "Discount on weekday afternoons",
    build: () => ({
      name: "Afternoon offer",
      kind: "PERCENT",
      value: 10,
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: "15:00",
      endTime: "18:00",
    }),
  },
];

/** The draft as the API expects it (dates as ISO strings, code upper-case). */
export function draftToDto(d: RuleDraft): DiscountRuleInputDto {
  return {
    ...d,
    code: d.trigger === "CODE" ? d.code.trim().toUpperCase() : null,
    description: d.description.trim() || null,
    maxDiscount: d.kind === "BUY_X_GET_Y" ? null : d.maxDiscount,
    buyQty: d.kind === "BUY_X_GET_Y" ? d.buyQty : null,
    getQty: d.kind === "BUY_X_GET_Y" ? d.getQty : null,
    categoryIds: d.scope === "CATEGORIES" ? d.categoryIds : [],
    menuItemIds: d.scope === "ITEMS" ? d.menuItemIds : [],
    tierIds: d.audience === "TIERS" ? d.tierIds : [],
    customerIds: d.audience === "CUSTOMERS" ? d.customerIds : [],
    orderSources: d.orderSources.filter((s): s is DiscountRuleSource => (DISCOUNT_RULE_SOURCES as readonly string[]).includes(s)),
  };
}
