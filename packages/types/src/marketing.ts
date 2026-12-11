import { z } from "zod";

export const discountKindSchema = z.enum(["PERCENT", "FLAT"]);

const discountValue = (kind: "PERCENT" | "FLAT", value: number) =>
  kind === "FLAT" || value <= 100;

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, - and _ only"),
    kind: discountKindSchema,
    value: z.coerce.number().positive(),
    minOrderAmount: z.coerce.number().min(0).default(0),
    maxDiscount: z.coerce.number().positive().optional(),
    validFrom: z.string().datetime().optional(),
    validUntil: z.string().datetime().optional(),
    usageLimit: z.coerce.number().int().positive().optional(),
    isActive: z.boolean().default(true),
  })
  .refine((v) => discountValue(v.kind, v.value), {
    message: "A percentage discount cannot exceed 100",
    path: ["value"],
  });
export type CouponDto = z.infer<typeof couponSchema>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

export const promotionSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: discountKindSchema,
    value: z.coerce.number().positive(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1),
    startTime: time,
    endTime: time,
    isActive: z.boolean().default(true),
  })
  .refine((v) => discountValue(v.kind, v.value), {
    message: "A percentage discount cannot exceed 100",
    path: ["value"],
  })
  .refine((v) => v.startTime < v.endTime, {
    message: "End time must be after start time",
    path: ["endTime"],
  });
export type PromotionDto = z.infer<typeof promotionSchema>;

export const campaignSchema = z.object({
  name: z.string().trim().min(1).max(80),
  channel: z.enum(["SMS", "EMAIL", "WHATSAPP"]),
  segment: z.enum(["ALL", "LOYAL", "LAPSED", "BIRTHDAY_MONTH"]).default("ALL"),
  message: z.string().trim().min(1).max(600),
});
export type CampaignDto = z.infer<typeof campaignSchema>;

export const equipmentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  location: z.string().trim().max(80).optional(),
  serviceIntervalDays: z.coerce.number().int().positive().optional(),
  lastServicedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional(),
});
export type EquipmentDto = z.infer<typeof equipmentSchema>;

export const serviceLogSchema = z.object({
  servicedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cost: z.coerce.number().min(0).optional(),
  note: z.string().max(300).optional(),
});
export type ServiceLogDto = z.infer<typeof serviceLogSchema>;

export const documentSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.enum(["SOP", "CONTRACT", "RECIPE", "PURCHASE", "OTHER"]).default("SOP"),
  body: z.string().min(1).max(50_000),
});
export type DocumentDto = z.infer<typeof documentSchema>;
export const documentUpdateSchema = documentSchema.partial();

// checkout may carry a coupon code
export const couponCodeSchema = z.string().trim().min(3).max(24);

// --- Discount engine -------------------------------------------------------

export const DISCOUNT_RULE_SOURCES = ["DINE_IN", "TAKEAWAY", "DELIVERY", "QR_ORDER", "KIOSK", "PHONE", "STOREFRONT"] as const;

const optionalDate = z
  .union([z.string().datetime(), z.literal(""), z.null()])
  .optional()
  .transform((v) => v || null);
const optionalTime = z
  .union([time, z.literal(""), z.null()])
  .optional()
  .transform((v) => v || null);
const optionalPositive = z
  .union([z.coerce.number().positive(), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v === "" || v == null ? null : v));
const optionalCount = z
  .union([z.coerce.number().int().positive(), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v === "" || v == null ? null : v));

export const discountRuleSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(200).optional().nullable(),
    isActive: z.boolean().default(true),
    trigger: z.enum(["AUTOMATIC", "CODE"]).default("AUTOMATIC"),
    code: z
      .string()
      .trim()
      .max(24)
      .regex(/^[A-Za-z0-9_-]*$/, "Letters, numbers, - and _ only")
      .optional()
      .nullable(),
    kind: z.enum(["PERCENT", "FLAT", "BUY_X_GET_Y"]),
    value: z.coerce.number().min(0),
    maxDiscount: optionalPositive,
    buyQty: optionalCount,
    getQty: optionalCount,
    scope: z.enum(["BILL", "CATEGORIES", "ITEMS"]).default("BILL"),
    categoryIds: z.array(z.string()).max(200).default([]),
    menuItemIds: z.array(z.string()).max(500).default([]),
    excludeMenuItemIds: z.array(z.string()).max(500).default([]),
    audience: z.enum(["ALL", "NEW_CUSTOMERS", "RETURNING", "MEMBERS", "TIERS", "CUSTOMERS"]).default("ALL"),
    tierIds: z.array(z.string()).max(50).default([]),
    customerIds: z.array(z.string()).max(500).default([]),
    orderSources: z.array(z.enum(DISCOUNT_RULE_SOURCES)).default([]),
    validFrom: optionalDate,
    validUntil: optionalDate,
    daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
    startTime: optionalTime,
    endTime: optionalTime,
    minOrderAmount: z.coerce.number().min(0).default(0),
    usageLimit: optionalCount,
    perCustomerLimit: optionalCount,
    stackable: z.boolean().default(false),
    showOnStore: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (v.kind === "PERCENT" && (v.value <= 0 || v.value > 100)) issue("value", "Enter a percentage between 1 and 100");
    if (v.kind === "FLAT" && v.value <= 0) issue("value", "Enter the amount off");
    if (v.kind === "BUY_X_GET_Y") {
      if (!v.buyQty) issue("buyQty", "How many to buy");
      if (!v.getQty) issue("getQty", "How many they get");
      if (v.value <= 0 || v.value > 100) issue("value", "Discount on the free items: 1–100%");
    }
    if (v.trigger === "CODE" && !(v.code && v.code.length >= 3)) issue("code", "Codes need at least 3 characters");
    if (v.scope === "CATEGORIES" && !v.categoryIds.length) issue("categoryIds", "Pick at least one category");
    if (v.scope === "ITEMS" && !v.menuItemIds.length) issue("menuItemIds", "Pick at least one item");
    if (v.audience === "TIERS" && !v.tierIds.length) issue("tierIds", "Pick at least one tier");
    if (v.audience === "CUSTOMERS" && !v.customerIds.length) issue("customerIds", "Pick at least one customer");
    if (!!v.startTime !== !!v.endTime) issue("endTime", "Set both start and end time, or neither");
    if (v.startTime && v.endTime && v.startTime === v.endTime) issue("endTime", "End time must differ from start time");
    if (v.validFrom && v.validUntil && v.validFrom > v.validUntil) issue("validUntil", "End date is before the start date");
  });
export type DiscountRuleDto = z.infer<typeof discountRuleSchema>;
export type DiscountRuleInputDto = z.input<typeof discountRuleSchema>;
