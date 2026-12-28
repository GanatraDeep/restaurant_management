import { z } from "zod";

// RasoiOS — kitchen SOPs, checklists, delivery playbooks, licences & AMCs.
//
// Kitchen content is written in more than one language: every piece of text
// a cook reads is an LText — English plus optional Hindi / Gujarati / Marathi.
// Screens show the reader's language and fall back to English.

export const SOP_LANGS = ["en", "hi", "gu", "mr"] as const;
export type SopLang = (typeof SOP_LANGS)[number];

const s = (max: number) => z.string().trim().max(max);

export const ltextSchema = z.object({
  en: s(2000).min(1, "Write it in English first"),
  hi: s(2000).optional(),
  gu: s(2000).optional(),
  mr: s(2000).optional(),
});
export type LText = z.infer<typeof ltextSchema>;

/** Same as ltextSchema but English may be blank (optional notes). */
export const ltextOptionalSchema = z.object({
  en: s(2000).optional(),
  hi: s(2000).optional(),
  gu: s(2000).optional(),
  mr: s(2000).optional(),
});

/** Pick the reader's language, falling back to English. */
export function ltext(t: Partial<Record<SopLang, string>> | null | undefined, lang: string): string {
  if (!t) return "";
  return (t as Record<string, string | undefined>)[lang]?.trim() || t.en || "";
}

/**
 * Variant engine: a dish has a Regular recipe plus any number of variants
 * (Jain, Vegan, No-onion-garlic, Allergen-free, regional). Each ingredient
 * and step says what changes for a variant — left out, or swapped.
 */
export const SOP_VARIANT_PRESETS = [
  { key: "JAIN", label: "Jain" },
  { key: "VEGAN", label: "Vegan" },
  { key: "NO_ONION_GARLIC", label: "No onion-garlic" },
  { key: "LESS_SPICY", label: "Less spicy" },
  { key: "GLUTEN_FREE", label: "Gluten-free" },
  { key: "NUT_FREE", label: "Nut-free" },
] as const;

const variantKey = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .regex(/^[A-Z0-9_]+$/, "Variant keys are capital letters, digits and _");

/** For one variant: drop this line, or replace it. */
export const variantChangeSchema = z.object({
  omit: z.boolean().optional(),
  text: ltextOptionalSchema.optional(),
  qty: s(30).optional(),
});
export type VariantChange = z.infer<typeof variantChangeSchema>;

/** Costing: how an ingredient's amount is measured and priced. */
export const COST_UNITS = ["g", "kg", "ml", "l", "pc"] as const;
export type CostUnit = (typeof COST_UNITS)[number];

export const sopIngredientSchema = z.object({
  name: ltextSchema,
  qty: s(40).optional(),
  unit: s(20).optional(),
  variants: z.record(variantKey, variantChangeSchema).optional(),
  /** Only in these variants (e.g. a Jain-only substitute). Empty = every variant. */
  only: z.array(variantKey).max(10).optional(),
  // ---- costing (managers only)
  /** Exact amount used, in costUnit (the qty text can be "to taste"). */
  costQty: z.number().min(0).max(1_000_000).nullable().optional(),
  costUnit: z.enum(COST_UNITS).optional(),
  /** ₹ per kg (g/kg), per litre (ml/l) or per piece (pc). */
  rate: z.number().min(0).max(10_000_000).nullable().optional(),
  /** Trim / cooking loss: 10 = buy 10% more than what lands on the plate. */
  wastePct: z.number().min(0).max(90).nullable().optional(),
  /**
   * Made from a prep recipe (a "miso": sauce, rice, filling made in a batch).
   * The rate then comes from that recipe's batch cost and is kept in step.
   */
  prepId: s(40).nullable().optional(),
});
export type SopIngredient = z.infer<typeof sopIngredientSchema>;

export const sopStepSchema = z.object({
  text: ltextSchema,
  minutes: z.number().int().min(0).max(600).optional(),
  photoUrl: s(300).optional(),
  /** Critical control point — temperature, timing or hygiene that must not be skipped. */
  critical: z.boolean().optional(),
  variants: z.record(variantKey, variantChangeSchema).optional(),
  /** Only in these variants (e.g. Jain-only steps). Empty = every variant. */
  only: z.array(variantKey).max(10).optional(),
});
export type SopStep = z.infer<typeof sopStepSchema>;

/** An accompaniment (dip, sauce) or packaging item (box, bag, sauce cup). */
export const sopLineSchema = z.object({
  name: ltextSchema,
  qty: s(30).optional(),
  details: ltextOptionalSchema.optional(),
  photos: z.array(s(300)).max(10).optional(),
  /** What one of these costs in this dish (₹), for the cost to make. */
  cost: z.number().min(0).max(1_000_000).nullable().optional(),
  only: z.array(variantKey).max(10).optional(),
});
export type SopLine = z.infer<typeof sopLineSchema>;

export const sopQuizSchema = z.object({
  q: ltextSchema,
  options: z.array(ltextSchema).min(2).max(5),
  answer: z.number().int().min(0).max(4),
});
export type SopQuizQuestion = z.infer<typeof sopQuizSchema>;

/** Anything else that goes into making one plate: gas, a garnish bought ready… */
export const sopCostExtraSchema = z.object({
  label: s(60).min(1),
  amount: z.number().min(0).max(1_000_000),
});

/**
 * Per variant (Jain…): photos, video, voice note and notes of its own. Blank
 * fields fall back to the regular dish, so only what really differs is kept.
 */
export const sopVariantMediaSchema = z.object({
  photos: z.array(s(300)).max(20).optional(),
  videoUrl: s(300).nullable().optional(),
  cuttingPhotos: z.array(s(300)).max(20).optional(),
  cuttingVideoUrl: s(300).nullable().optional(),
  audioUrl: s(300).nullable().optional(),
  plating: ltextOptionalSchema.optional(),
  packingNotes: ltextOptionalSchema.optional(),
  allergenNotes: ltextOptionalSchema.optional(),
});
export type SopVariantMedia = z.infer<typeof sopVariantMediaSchema>;

/**
 * A selling price of its own on one channel (Zomato, walk-in…) and / or for one
 * version (JAIN). channel "" is the normal menu price, variant "" the regular dish.
 */
export const sopChannelPriceSchema = z.object({
  channel: z.string().trim().max(30).default(""),
  variant: z.string().trim().max(20).default(""),
  price: z.number().min(0).max(1_000_000),
});
export type SopChannelPrice = z.infer<typeof sopChannelPriceSchema>;
export const sopChannelPricesSchema = z.array(sopChannelPriceSchema).max(80);

const priceKey = (s: string) => s.trim().toLowerCase();
/**
 * What the dish sells for on a channel, for a version: that exact price, else the
 * channel's price for the regular dish, else the version's menu price, else the
 * menu price. null when nothing is set.
 */
export function priceFor(
  dish: { menuPrice?: unknown; channelPrices?: unknown },
  channel = "",
  variant = "",
): number | null {
  const list = (Array.isArray(dish.channelPrices) ? dish.channelPrices : []) as SopChannelPrice[];
  const find = (c: string, v: string) =>
    list.find((p) => p && priceKey(p.channel ?? "") === priceKey(c) && priceKey(p.variant ?? "") === priceKey(v))?.price;
  const menu = dish.menuPrice == null || dish.menuPrice === "" ? null : Number(dish.menuPrice);
  const tries = [
    channel && variant ? find(channel, variant) : undefined,
    channel ? find(channel, "") : undefined,
    variant ? find("", variant) : undefined,
  ];
  for (const t of tries) if (t != null && Number.isFinite(t)) return t;
  return menu != null && Number.isFinite(menu) ? menu : null;
}

/** Drops blank rows and keeps one price per channel + version (the last one typed). */
export function cleanChannelPrices(list: SopChannelPrice[] | undefined): SopChannelPrice[] {
  const out = new Map<string, SopChannelPrice>();
  for (const p of list ?? []) {
    if (!p || p.price == null || !Number.isFinite(p.price)) continue;
    const channel = (p.channel ?? "").trim();
    const variant = (p.variant ?? "").trim().toUpperCase();
    if (!channel && !variant) continue; // that is just the menu price
    out.set(`${priceKey(channel)}|${variant}`, { channel, variant, price: Math.round(p.price * 100) / 100 });
  }
  return [...out.values()];
}

export const sopSchema = z.object({
  title: ltextSchema,
  category: s(60).optional(),
  categoryId: s(40).nullable().optional(),
  /** Menu price (₹) — the cost calculator compares the cost to make with it. */
  menuPrice: z.number().min(0).max(1_000_000).nullable().optional(),
  /** Prices of its own per channel / version (managers only); left out = unchanged. */
  channelPrices: sopChannelPricesSchema.optional(),
  description: ltextOptionalSchema.optional(),
  /** "Served in a 200 g glass jar". */
  servingFormat: ltextOptionalSchema.optional(),
  photos: z.array(s(300)).max(20).default([]),
  videoUrl: s(300).nullable().optional(),
  cuttingPhotos: z.array(s(300)).max(20).default([]),
  cuttingVideoUrl: s(300).nullable().optional(),
  doList: z.array(ltextSchema).max(30).default([]),
  dontList: z.array(ltextSchema).max(30).default([]),
  packingNotes: ltextOptionalSchema.optional(),
  allergenNotes: ltextOptionalSchema.optional(),
  variantMedia: z.record(variantKey, sopVariantMediaSchema).default({}),
  costExtras: z.array(sopCostExtraSchema).max(20).default([]),
  yieldText: s(80).optional(),
  /** A prep recipe (miso) made in a batch and used inside dishes, not sold. */
  isPrep: z.boolean().default(false),
  /** What one batch makes: 1.8 kg, 2 L… (costing: ₹ per kg / L of the prep). */
  batchQty: z.number().min(0).max(1_000_000).nullable().optional(),
  batchUnit: z.enum(COST_UNITS).nullable().optional(),
  /** …and how many portions that is (costing: ₹ per portion). */
  batchPortions: z.number().min(0).max(100_000).nullable().optional(),
  prepMinutes: z.number().int().min(0).max(1440).optional(),
  variants: z.array(variantKey).max(10).default([]),
  ingredients: z.array(sopIngredientSchema).max(120).default([]),
  // A dish can be saved before its method is written (steps "not added yet").
  steps: z.array(sopStepSchema).max(80).default([]),
  packaging: z.array(sopLineSchema).max(30).default([]),
  accompaniments: z.array(sopLineSchema).max(30).default([]),
  plating: ltextOptionalSchema.optional(),
  quiz: z.array(sopQuizSchema).max(10).default([]),
  audioUrl: s(300).nullable().optional(),
  coverUrl: s(300).nullable().optional(),
  /** Short line kept in the change history: "Less salt in gravy". */
  changeNote: s(200).optional(),
});
export type SopDto = z.infer<typeof sopSchema>;

export const sopAckSchema = z.object({
  answers: z.array(z.number().int().min(0).max(4)).max(10).default([]),
});
export type SopAckDto = z.infer<typeof sopAckSchema>;

export const sopLibraryImportSchema = z.object({
  keys: z.array(s(60)).min(1).max(50),
});

// ---------------------------------------------------------------- Checklists

export const CHECK_ITEM_KINDS = ["CHECK", "TEMP", "NUMBER"] as const;

export const checklistItemSchema = z.object({
  id: s(40).min(1),
  label: ltextSchema,
  /** Heading the item sits under ("Gas & water", "Garbage"…). */
  group: ltextOptionalSchema.optional(),
  kind: z.enum(CHECK_ITEM_KINDS).default("CHECK"),
  min: z.number().min(-100).max(1000).optional(),
  max: z.number().min(-100).max(1000).optional(),
  unit: s(10).optional(),
});
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

export const checklistTemplateSchema = z.object({
  name: ltextSchema,
  frequency: z.enum(["DAILY", "WEEKLY"]).default("DAILY"),
  /** "HH:MM" local time — after this, the team gets a reminder if it isn't done. */
  dueTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time as HH:MM")
    .nullable()
    .optional(),
  items: z.array(checklistItemSchema).min(1, "Add at least one item").max(60),
  isActive: z.boolean().optional(),
});
export type ChecklistTemplateDto = z.infer<typeof checklistTemplateSchema>;

export const checklistEntrySchema = z.object({
  itemId: s(40).min(1),
  ok: z.boolean().optional(),
  value: z.number().min(-100).max(1000).nullable().optional(),
  note: s(200).optional(),
  /**
   * A correction to a ticked item: staff can't untick or overwrite history,
   * they add a note instead (kept with who and when).
   */
  correction: s(200).optional(),
});
export type ChecklistEntryDto = z.infer<typeof checklistEntrySchema>;

// ---------------------------------------------------------------- Playbooks

export const PLAYBOOK_CHANNELS = [
  "HOUSE",
  "ZOMATO",
  "SWIGGY",
  "OWN_DELIVERY",
  "OWN_APP",
  "UBER",
  "PORTER",
  "TAKEAWAY",
  "DINE_IN",
  "OTHER",
] as const;

/** Delivery vehicle fit: which bikes/scooters can carry the boxes. */
export const VEHICLE_TIERS = ["BEST", "LIMITED", "NO"] as const;

export const playbookSchema = z.object({
  channel: z.enum(PLAYBOOK_CHANNELS),
  title: ltextSchema,
  sections: z
    .array(
      z.object({
        heading: ltextSchema,
        items: z.array(ltextSchema).max(40),
        photos: z.array(s(300)).max(10).optional(),
      }),
    )
    .min(1)
    .max(20),
  vehicles: z
    .array(z.object({ name: ltextSchema, tier: z.enum(VEHICLE_TIERS), capacity: ltextOptionalSchema.optional() }))
    .max(30)
    .default([]),
});
export type PlaybookDto = z.infer<typeof playbookSchema>;

// ---------------------------------------------------------------- Licences & AMCs

export const COMPLIANCE_KINDS = ["LICENCE", "AMC", "CERTIFICATE", "INSURANCE", "OTHER"] as const;

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date as YYYY-MM-DD");

export const complianceSchema = z.object({
  kind: z.enum(COMPLIANCE_KINDS),
  name: s(120).min(1),
  number: s(80).optional(),
  provider: s(120).optional(),
  providerPhone: s(20).optional(),
  issuedOn: dateStr.nullable().optional(),
  expiresOn: dateStr.nullable().optional(),
  remindDays: z.number().int().min(1).max(365).default(30),
  cost: z.number().min(0).max(10_000_000).nullable().optional(),
  notes: s(500).optional(),
  /** Group on the AMC screen: equipment, safety, licences, insurance… */
  group: s(40).optional(),
  /** How often it renews; the next due date is worked out on renewal. */
  cycle: z.enum(["NONE", "MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]).optional(),
});
export type ComplianceDto = z.infer<typeof complianceSchema>;

export const complianceRenewSchema = z.object({
  issuedOn: dateStr.optional(),
  /** Optional for items with a cycle: worked out from the service date. */
  expiresOn: dateStr.optional(),
  cost: z.number().min(0).max(10_000_000).nullable().optional(),
  number: s(80).optional(),
  /** What was done, e.g. "Filter changed, technician Ramesh". */
  note: s(300).optional(),
});

/** One past service / renewal of an AMC or licence item. */
export interface ComplianceService {
  /** The day it was done (yyyy-mm-dd). */
  on: string;
  note?: string;
  cost?: number | null;
  byName: string;
  /** When it was recorded. */
  at: string;
}

// ---------------------------------------------------------------- Dish categories

export const sopCategorySchema = z.object({
  name: ltextSchema,
  /** Short code shown on the card: "SIZ", "BWL". */
  code: s(6).optional(),
  color: s(20).optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  /** false = only managers see this section (e.g. recipes not ready). */
  staffVisible: z.boolean().optional(),
});
export type SopCategoryDto = z.infer<typeof sopCategorySchema>;

// ---------------------------------------------------------------- Costing

export const sopCostSettingsSchema = z.object({
  /** Food cost target, % of menu price (28 = 28%). */
  foodCostTarget: z.number().min(1).max(100),
  /** Sales channels and their commission, for margin per channel. */
  channels: z.array(z.object({ name: s(30).min(1), commissionPct: z.number().min(0).max(80) })).max(8),
});
export type SopCostSettingsDto = z.infer<typeof sopCostSettingsSchema>;

/** Patch only the costing bits of a dish (rates, exact amounts, extra costs). */
export const sopCostPatchSchema = z.object({
  menuPrice: z.number().min(0).max(1_000_000).nullable().optional(),
  channelPrices: sopChannelPricesSchema.optional(),
  /** Plates sold in a typical month — for menu engineering (popularity). */
  soldPerMonth: z.number().int().min(0).max(1_000_000).nullable().optional(),
  ingredients: z
    .array(
      z.object({
        index: z.number().int().min(0).max(200),
        costQty: z.number().min(0).max(1_000_000).nullable().optional(),
        costUnit: z.enum(COST_UNITS).optional(),
        rate: z.number().min(0).max(10_000_000).nullable().optional(),
        wastePct: z.number().min(0).max(90).nullable().optional(),
        /** Link the line to a prep recipe (null unlinks). */
        prepId: z.string().max(40).nullable().optional(),
      }),
    )
    .max(200)
    .default([]),
  accompaniments: z.array(z.object({ index: z.number().int().min(0).max(50), cost: z.number().min(0).max(1_000_000).nullable() })).max(50).default([]),
  packaging: z.array(z.object({ index: z.number().int().min(0).max(50), cost: z.number().min(0).max(1_000_000).nullable() })).max(50).default([]),
  costExtras: z.array(sopCostExtraSchema).max(20).optional(),
});
export type SopCostPatchDto = z.infer<typeof sopCostPatchSchema>;

// ---------------------------------------------------------------- Rate book

/** Where a rate change came from: a dish page, an Excel upload, or the rate book. */
export const RATE_SOURCES = ["DISH", "EXCEL", "RATE_BOOK", "FIRST_SEEN"] as const;

/**
 * Set one ingredient's rate in every dish that uses it, and/or which
 * Directory vendor it is bought from. Matched by English name.
 */
export const ingredientRateSchema = z.object({
  name: s(120).min(1, "Enter the ingredient"),
  /** ₹ per kg / litre / piece; omit to keep the dishes' rates as they are. */
  rate: z.number().min(0).max(10_000_000).nullable().optional(),
  /** Directory vendor; null unlinks, omit keeps. */
  vendorId: z.string().max(40).nullable().optional(),
  note: s(200).optional(),
});
export type IngredientRateDto = z.infer<typeof ingredientRateSchema>;

/** The most-used unit of an ingredient's amount, as its rate basis. */
export function ingredientUnit(i: { costQty?: number | null; costUnit?: CostUnit; qty?: string }): CostUnit | undefined {
  return i.costUnit ?? parseCostQty(i.qty)?.unit ?? undefined;
}

const UNIT_ALIASES: Record<string, CostUnit> = {
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g", gr: "g",
  kg: "kg", kgs: "kg", kilo: "kg", kilogram: "kg",
  ml: "ml", millilitre: "ml", milliliter: "ml",
  l: "l", ltr: "l", litre: "l", liter: "l", lt: "l",
  pc: "pc", pcs: "pc", piece: "pc", pieces: "pc", nos: "pc", no: "pc", unit: "pc", units: "pc", portion: "pc", portions: "pc",
};

/**
 * Reads an exact amount out of free quantity text, for costing: "250 g",
 * "2 Tbsp (30 g)" → 30 g, "10 (25 g)" → 25 g, "2 nos" → 2 pc, "1.5 kg".
 * Vague amounts ("to taste", "a pinch", "1-2 tsp") give null — enter them by hand.
 */
export function parseCostQty(text: string | null | undefined): { qty: number; unit: CostUnit } | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const tryMatch = (s: string) => {
    const m = s.match(/(\d+(?:\.\d+)?)\s*(kgs?|kilo(?:gram)?|grams?|gms?|gr|g|millilit(?:re|er)|ml|lit(?:re|er)|ltr|lt|l|pcs?|pieces?|nos?|units?|portions?)\b/);
    return m ? { qty: Number(m[1]), unit: UNIT_ALIASES[m[2]] ?? null } : null;
  };
  // A weight/volume in brackets is the exact one: "2 Tbsp (30 g)".
  const inBrackets = t.match(/\(([^)]*)\)/);
  const hit = (inBrackets && tryMatch(inBrackets[1])) || tryMatch(t);
  if (hit && hit.unit) return { qty: hit.qty, unit: hit.unit };
  // A bare count ("2", "3 slices") only when it's a plain number.
  const bare = t.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  return bare ? { qty: Number(bare[1]), unit: "pc" } : null;
}

/** Cost of one ingredient in the dish (₹), or null when amount/rate are missing. */
export function ingredientCost(i: { costQty?: number | null; costUnit?: CostUnit; rate?: number | null; wastePct?: number | null; qty?: string }): number | null {
  const parsed = i.costQty != null && i.costUnit ? { qty: i.costQty, unit: i.costUnit } : parseCostQty(i.qty);
  if (!parsed || i.rate == null) return null;
  const base = parsed.unit === "g" || parsed.unit === "ml" ? parsed.qty / 1000 : parsed.qty;
  const waste = i.wastePct ? 1 / (1 - Math.min(i.wastePct, 90) / 100) : 1;
  return Math.round(base * i.rate * waste * 100) / 100;
}

/** Is this line part of the given variant ("" = regular)? */
export function inVariant(line: { only?: string[]; variants?: Record<string, { omit?: boolean }> }, variant: string): boolean {
  if (line.only?.length && !line.only.includes(variant)) return false;
  if (variant && line.variants?.[variant]?.omit) return false;
  return true;
}

export interface DishCost {
  /** Ingredients that have an amount and a rate. */
  ingredients: number;
  accompaniments: number;
  packaging: number;
  extras: number;
  /** Cost to make one plate; null until at least one ingredient is priced. */
  total: number | null;
  priced: number;
  /** Ingredients still missing an exact amount or a rate. */
  missing: number;
}

/**
 * Cost to make one plate of a dish (regular, or a variant such as Jain):
 * priced ingredients + accompaniments + packaging + other costs.
 */
export function dishCost(
  dish: { ingredients?: unknown; accompaniments?: unknown; packaging?: unknown; costExtras?: unknown },
  variant = "",
): DishCost {
  const arr = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
  type I = Parameters<typeof ingredientCost>[0] & { only?: string[]; variants?: Record<string, { omit?: boolean; qty?: string }> };
  let ing = 0;
  let priced = 0;
  let missing = 0;
  for (const i of arr<I>(dish.ingredients)) {
    if (!inVariant(i, variant)) continue;
    const vq = variant ? i.variants?.[variant]?.qty : undefined;
    const c = ingredientCost(vq ? { ...i, qty: vq, costQty: parseCostQty(vq)?.qty ?? i.costQty, costUnit: parseCostQty(vq)?.unit ?? i.costUnit } : i);
    if (c == null) missing++;
    else {
      ing += c;
      priced++;
    }
  }
  const lineSum = (v: unknown) =>
    arr<{ cost?: number | null; only?: string[] }>(v).reduce((n, l) => n + (inVariant(l, variant) ? Number(l.cost) || 0 : 0), 0);
  const accompaniments = lineSum(dish.accompaniments);
  const packaging = lineSum(dish.packaging);
  const extras = arr<{ amount?: number }>(dish.costExtras).reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    ingredients: r2(ing),
    accompaniments: r2(accompaniments),
    packaging: r2(packaging),
    extras: r2(extras),
    total: priced || accompaniments || packaging || extras ? r2(ing + accompaniments + packaging + extras) : null,
    priced,
    missing,
  };
}

/** What the rate is per: "kg", "L" or "pc". */
export const rateBasis = (u: CostUnit | undefined | null) => (u === "g" || u === "kg" ? "kg" : u === "ml" || u === "l" ? "L" : "pc");

// ---------------------------------------------------------------- Prep recipes (misos)

/** A dish or prep recipe as far as prep costing needs it. */
export interface PrepSource {
  id: string;
  isPrep?: boolean;
  batchQty?: number | null;
  batchUnit?: string | null;
  batchPortions?: number | null;
  ingredients?: unknown;
  accompaniments?: unknown;
  packaging?: unknown;
  costExtras?: unknown;
}

/** What one batch of a prep recipe costs, and per kg / L / portion. */
export interface PrepCost {
  /** Cost of one batch; null until an ingredient is priced. */
  batch: number | null;
  /** ₹ per kg or L of the batch (null without a batch weight / volume). */
  perUnit: number | null;
  unitBasis: "kg" | "L" | null;
  /** ₹ per portion (null without a portion count). */
  perPortion: number | null;
  /** Ingredients still missing an amount or a rate. */
  missing: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The rate a dish line made from a prep recipe should carry: ₹ per kg / L when
 * the line is a weight / volume the batch is measured in, ₹ per portion when the
 * line counts portions or pieces. Null when the units don't meet (fix the line).
 */
export function prepLineRate(line: SopIngredient, prep: PrepCost | null | undefined): number | null {
  if (!prep) return null;
  const basis = rateBasis(ingredientUnit(line));
  if (basis === "pc") return prep.perPortion;
  return prep.unitBasis === basis ? prep.perUnit : null;
}

/**
 * Batch cost of every prep recipe, following preps used inside preps (a loop is
 * cut, never followed). Dish lines linked to a prep use these rates.
 */
export function prepCosts(sops: PrepSource[]): Map<string, PrepCost> {
  const preps = new Map(sops.filter((s) => s.isPrep).map((s) => [s.id, s]));
  const out = new Map<string, PrepCost>();
  const busy = new Set<string>();
  const calc = (id: string): PrepCost | null => {
    const done = out.get(id);
    if (done) return done;
    const p = preps.get(id);
    if (!p || busy.has(id)) return null;
    busy.add(id);
    const ingredients = (Array.isArray(p.ingredients) ? (p.ingredients as SopIngredient[]) : []).map((i) =>
      i.prepId ? { ...i, rate: prepLineRate(i, calc(i.prepId)) } : i,
    );
    busy.delete(id);
    const c = dishCost({ ...p, ingredients });
    const unit = COST_UNITS.includes(p.batchUnit as CostUnit) ? (p.batchUnit as CostUnit) : null;
    const amount = unit && p.batchQty ? (unit === "g" || unit === "ml" ? p.batchQty / 1000 : p.batchQty) : 0;
    const basis = unit && unit !== "pc" ? (rateBasis(unit) as "kg" | "L") : null;
    // A batch counted in pieces is a portion count.
    const portions = p.batchPortions || (unit === "pc" ? p.batchQty : null) || 0;
    const res: PrepCost = {
      batch: c.total,
      perUnit: c.total != null && basis && amount > 0 ? r2(c.total / amount) : null,
      unitBasis: basis,
      perPortion: c.total != null && portions > 0 ? r2(c.total / portions) : null,
      missing: c.missing,
    };
    out.set(id, res);
    return res;
  };
  for (const id of preps.keys()) calc(id);
  return out;
}

// ---------------------------------------------------------------- Kitchen guides

/**
 * Knowledge pages: cleaning & washing, storage, hygiene tips, party list.
 * STEPS = numbered method, POINTS = bullet rules, TABLE = item + note rows,
 * CHECKLIST = grouped tick list (party equipment), LOG = a dated log (oil change).
 */
export const GUIDE_SECTIONS = ["CLEANING", "STORAGE", "HYGIENE", "PARTY"] as const;
export const GUIDE_KINDS = ["STEPS", "POINTS", "TABLE", "CHECKLIST", "LOG"] as const;

export const kitchenGuideSchema = z.object({
  section: z.enum(GUIDE_SECTIONS),
  kind: z.enum(GUIDE_KINDS),
  title: ltextSchema,
  color: s(20).optional(),
  /** "Check daily — end of day". */
  frequency: ltextOptionalSchema.optional(),
  /** "Target 1–4°C". */
  target: ltextOptionalSchema.optional(),
  featured: z.boolean().optional(),
  points: z.array(ltextSchema).max(80).default([]),
  rows: z.array(z.object({ item: ltextSchema, notes: ltextOptionalSchema.optional() })).max(80).default([]),
  groups: z.array(z.object({ name: ltextSchema, items: z.array(ltextSchema).max(120) })).max(30).default([]),
  /** Party list: do's and don'ts shown under the checklist. */
  doList: z.array(ltextSchema).max(30).default([]),
  dontList: z.array(ltextSchema).max(30).default([]),
  /** LOG pages: which log they show ("OIL"). */
  logKind: s(20).optional(),
  photos: z.array(s(300)).max(20).default([]),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});
export type KitchenGuideDto = z.infer<typeof kitchenGuideSchema>;

// ---------------------------------------------------------------- Kitchen logs

/** OIL = oil change log; IN / OUT = daily ledger of items coming in and going out. */
export const KITCHEN_LOG_KINDS = ["OIL", "IN", "OUT"] as const;

export const kitchenLogSchema = z.object({
  kind: z.enum(KITCHEN_LOG_KINDS),
  /** When it happened (ISO); defaults to now. */
  at: z.string().datetime().optional(),
  item: s(120).optional(),
  qty: s(40).optional(),
  note: s(300).optional(),
});
export type KitchenLogDto = z.infer<typeof kitchenLogSchema>;

// ---------------------------------------------------------------- Vendor directory

export const VENDOR_CATEGORIES = [
  "GROCERIES", "VEGETABLES", "DAIRY", "PACKAGING", "GAS", "STATIONERY", "PRINTER", "TECH",
  "MECHANIC", "MAINTENANCE", "PEST_CONTROL", "LAUNDRY", "DELIVERY", "EMERGENCY", "OTHER",
] as const;

export const vendorSchema = z.object({
  category: z.enum(VENDOR_CATEGORIES),
  name: s(120).min(1, "Enter the vendor's name"),
  contactPerson: s(80).optional(),
  phone: s(20).optional(),
  altPhone: s(20).optional(),
  website: s(200).optional(),
  notes: s(500).optional(),
  photoUrl: s(300).nullable().optional(),
});
export type VendorDto = z.infer<typeof vendorSchema>;

// ---------------------------------------------------------------- Community (owner only)

/** PERSONAL keeps the app private to this kitchen; COMMUNITY opens the owner's private circle. */
export const COMMUNITY_MODES = ["PERSONAL", "COMMUNITY"] as const;
export const COMMUNITY_MEMBER_TYPES = ["FOUNDER", "CHEF", "CONSULTANT", "OPINION", "OTHER"] as const;
export const COMMUNITY_MEMBER_STATUSES = ["MEMBER", "INTERESTED"] as const;

export const communityModeSchema = z.object({ mode: z.enum(COMMUNITY_MODES).nullable() });
export type CommunityModeDto = z.infer<typeof communityModeSchema>;

export const communityMemberSchema = z.object({
  name: s(120).min(1, "Enter a name"),
  nameHi: s(120).optional(),
  type: z.enum(COMMUNITY_MEMBER_TYPES),
  business: s(120).optional(),
  city: s(80).optional(),
  phone: s(20).optional(),
  website: s(200).optional(),
  status: z.enum(COMMUNITY_MEMBER_STATUSES),
  notes: s(1000).optional(),
  photoUrl: s(300).nullable().optional(),
});
export type CommunityMemberDto = z.infer<typeof communityMemberSchema>;

export const communityTopicSchema = z.object({
  title: s(300).min(1, "Enter the topic"),
  titleHi: s(300).optional(),
  notes: s(2000).optional(),
});
export type CommunityTopicDto = z.infer<typeof communityTopicSchema>;

// ---------------------------------------------------------------- Photo log

export const sopPhotoSchema = z.object({
  url: s(300).min(1),
  variant: variantKey.nullable().optional(),
  note: s(200).optional(),
});
export type SopPhotoDto = z.infer<typeof sopPhotoSchema>;

// ---------------------------------------------------------------- Import bundle

/**
 * A whole kitchen in one file, for moving content into RasoiOS: sections,
 * dishes (in the Kitchen SOP HTML format, mapped on import), guides,
 * playbooks, checklists, AMC/licences and vendors. Photos travel in `images`
 * and are referred to as "img:<key>" so the other fields stay small.
 */
export const sopBundleSchema = z.object({
  format: z.literal("rasoios-bundle"),
  version: z.literal(1),
  images: z.record(z.string().max(80), z.string().max(8_000_000)).default({}),
  categories: z
    .array(sopCategorySchema.extend({ key: s(60).min(1) }))
    .max(100)
    .default([]),
  legacyDishes: z.array(z.record(z.string(), z.unknown())).max(1000).default([]),
  guides: z.array(kitchenGuideSchema).max(200).default([]),
  playbooks: z.array(playbookSchema).max(30).default([]),
  checklists: z.array(checklistTemplateSchema).max(50).default([]),
  compliance: z.array(complianceSchema).max(200).default([]),
  vendors: z.array(vendorSchema).max(500).default([]),
});
export type SopBundle = z.infer<typeof sopBundleSchema>;
