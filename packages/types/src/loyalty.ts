import { z } from "zod";

export const LOYALTY_EARN_KINDS = [
  "DINE_IN",
  "TAKEAWAY",
  "DELIVERY",
  "QR_ORDER",
  "KIOSK",
  "PHONE",
  "STOREFRONT",
] as const;

export const loyaltyProgramSchema = z.object({
  enabled: z.boolean(),
  name: z.string().trim().min(1).max(40),
  mode: z.enum(["POINTS", "CASHBACK"]),
  earnPerCurrency: z.coerce.number().int().min(1).max(100000),
  pointValue: z.coerce.number().min(0).max(1000),
  cashbackPercent: z.coerce.number().min(0).max(100),
  minBillToEarn: z.coerce.number().min(0),
  earnOn: z.array(z.enum(LOYALTY_EARN_KINDS)),
  minPointsToRedeem: z.coerce.number().int().min(0),
  maxRedeemPercent: z.coerce.number().int().min(1).max(100),
  expiryDays: z.coerce.number().int().min(0).max(3650).nullable().optional(),
  signupBonus: z.coerce.number().int().min(0).max(1000000),
  birthdayBonus: z.coerce.number().int().min(0).max(1000000),
  anniversaryBonus: z.coerce.number().int().min(0).max(1000000),
  firstOnlineBonus: z.coerce.number().int().min(0).max(1000000),
  referrerBonus: z.coerce.number().int().min(0).max(1000000),
  refereeBonus: z.coerce.number().int().min(0).max(1000000),
  notifyWhatsApp: z.boolean(),
});
export type LoyaltyProgramDto = z.infer<typeof loyaltyProgramSchema>;

export const LOYALTY_TIER_COLORS = ["bronze", "silver", "gold", "platinum", "diamond", "emerald", "ruby"] as const;

export const loyaltyTierSchema = z.object({
  name: z.string().trim().min(1).max(30),
  minSpend: z.coerce.number().min(0),
  minVisits: z.coerce.number().int().min(0),
  earnMultiplier: z.coerce.number().min(0.1).max(10),
  color: z.string().trim().max(20),
  perks: z.string().trim().max(200).nullable().optional(),
  sortOrder: z.coerce.number().int().optional(),
});
export type LoyaltyTierDto = z.infer<typeof loyaltyTierSchema>;

export const loyaltyRewardSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).nullable().optional(),
  pointsCost: z.coerce.number().int().min(1),
  value: z.coerce.number().min(0),
  imageUrl: z.string().max(2048).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});
export type LoyaltyRewardDto = z.infer<typeof loyaltyRewardSchema>;

export const loyaltyAdjustSchema = z.object({
  points: z.coerce.number().int().min(-1000000).max(1000000),
  note: z.string().trim().min(1, "Add a reason").max(120),
});
export type LoyaltyAdjustDto = z.infer<typeof loyaltyAdjustSchema>;
