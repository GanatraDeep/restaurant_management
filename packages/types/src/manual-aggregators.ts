import { z } from "zod";

/**
 * Food apps entered by hand (Zomato, Swiggy, Magicpin... any name). Until the
 * apps are integrated, staff punch each app order into the POS; the owner
 * tracks what the app keeps and what it actually paid out.
 */
export const aggregatorAccountSchema = z.object({
  name: z.string().trim().min(1).max(40),
  commissionPct: z.number().min(0).max(100),
  gstOnCommission: z.boolean().default(true),
  fixedFee: z.number().min(0).max(100000).default(0),
  gstByAggregator: z.boolean().default(true),
  hideBillPrices: z.boolean().default(false),
  color: z.string().max(20).nullish(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});
export type AggregatorAccountDto = z.infer<typeof aggregatorAccountSchema>;

/** Prices / on-off of items on one app. price null = the item's normal price. */
export const aggregatorPricesSchema = z.object({
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        price: z.number().min(0).max(1_000_000).nullable(),
        isAvailable: z.boolean(),
      }),
    )
    .max(5000),
});
export type AggregatorPricesDto = z.infer<typeof aggregatorPricesSchema>;

export const AGGREGATOR_ADJUSTMENT_REASONS = [
  "CUSTOMER_COMPLAINT",
  "NOT_PAID",
  "PARTIAL_REFUND",
  "PENALTY",
  "EXTRA_CHARGE",
  "EXTRA_PAID",
  "OTHER",
] as const;
export const AGGREGATOR_ADJUSTMENT_LABEL: Record<(typeof AGGREGATOR_ADJUSTMENT_REASONS)[number], string> = {
  CUSTOMER_COMPLAINT: "Customer complaint (refunded by app)",
  NOT_PAID: "App did not pay this order",
  PARTIAL_REFUND: "Partial refund",
  PENALTY: "Penalty / cancellation charge",
  EXTRA_CHARGE: "Extra charge by app (ads, packaging...)",
  EXTRA_PAID: "App paid extra",
  OTHER: "Other",
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** amount: negative = less money for the restaurant, positive = more. */
export const aggregatorAdjustmentSchema = z.object({
  aggregatorAccountId: z.string().min(1),
  orderId: z.string().min(1).optional(),
  amount: z
    .number()
    .min(-10_000_000)
    .max(10_000_000)
    .refine((v) => v !== 0, "Enter an amount"),
  reason: z.enum(AGGREGATOR_ADJUSTMENT_REASONS),
  note: z.string().trim().max(300).optional(),
  /** Required without an order; an order's adjustment counts on the order's day. */
  date: day.optional(),
});
export type AggregatorAdjustmentDto = z.infer<typeof aggregatorAdjustmentSchema>;

export const aggregatorPayoutSchema = z
  .object({
    aggregatorAccountId: z.string().min(1),
    fromDate: day,
    toDate: day,
    receivedOn: day,
    amount: z.number().min(-10_000_000).max(10_000_000),
    reference: z.string().trim().max(80).optional(),
    note: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.toDate >= v.fromDate, { message: "The period ends before it starts", path: ["toDate"] });
export type AggregatorPayoutDto = z.infer<typeof aggregatorPayoutSchema>;
