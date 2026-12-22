import { z } from "zod";
import { cartItemSchema } from "./orders";

/** Slug in the public link /s/<slug>: lowercase letters, digits and dashes. */
export const storefrontSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "Use 3–40 lowercase letters, numbers or dashes");

export const STOREFRONT_SECTION_IDS = [
  "hero",
  "announcement",
  "offers",
  "featured",
  "loyalty",
  "menu",
  "about",
  "gallery",
  "branches",
  "contact",
] as const;
export type StorefrontSectionId = (typeof STOREFRONT_SECTION_IDS)[number];

export const storefrontThemeSchema = z.object({
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  text: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  font: z.string().max(40).optional(),
  radius: z.coerce.number().min(0).max(32).optional(),
  menuLayout: z.enum(["grid", "list", "compact", "magazine"]).optional(),
  dark: z.boolean().optional(),
});
export type StorefrontTheme = z.infer<typeof storefrontThemeSchema>;

const opt = (max: number) => z.string().trim().max(max).nullable().optional();

export const storefrontSettingsSchema = z.object({
  slug: storefrontSlugSchema.optional(),
  published: z.boolean().optional(),
  template: z.string().trim().min(1).max(40).optional(),
  theme: storefrontThemeSchema.optional(),
  tagline: opt(120),
  about: opt(1500),
  bannerUrl: opt(2048),
  bannerTitle: opt(80),
  bannerSubtitle: opt(160),
  announcement: opt(160),
  sections: z
    .array(z.object({ id: z.enum(STOREFRONT_SECTION_IDS), visible: z.boolean() }))
    .optional(),
  featuredItemIds: z.array(z.string()).max(24).optional(),
  instagram: opt(200),
  facebook: opt(200),
  whatsapp: opt(20),
  contactPhone: opt(20),
  contactEmail: opt(120),
  seoTitle: opt(70),
  seoDescription: opt(170),
});
export type StorefrontSettingsDto = z.infer<typeof storefrontSettingsSchema>;

export const STOREFRONT_PAY_MODES = ["PAY_FIRST", "COD", "BOTH"] as const;

export const storefrontBranchSchema = z.object({
  storefrontListed: z.boolean().optional(),
  storefrontDelivery: z.boolean().optional(),
  storefrontTakeaway: z.boolean().optional(),
  storefrontPayMode: z.enum(STOREFRONT_PAY_MODES).optional(),
  storefrontPaused: z.boolean().optional(),
  storefrontBookings: z.boolean().optional(),
  storefrontBookingNote: opt(160),
  storefrontTablePicker: z.boolean().optional(),
  storefrontBookingWhatsApp: z.boolean().optional(),
});
export type StorefrontBranchDto = z.infer<typeof storefrontBranchSchema>;

/** A table request from the website. Date and time are the outlet's local time. */
export const BOOKING_OCCASIONS = [
  "Birthday",
  "Anniversary",
  "Party",
  "Date night",
  "Family meal",
  "Business meal",
] as const;
export type BookingOccasion = (typeof BOOKING_OCCASIONS)[number];

export const storefrontBookingSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(60),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^\+?\d{10,13}$/, "Enter a valid mobile number")),
  guests: z.coerce.number().int().min(1, "At least 1 guest").max(50),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time"),
  /** What the visit is for; shown to staff with the booking. */
  occasion: z.enum(BOOKING_OCCASIONS).optional(),
  /** Seating / arrangement requests: decoration, cake, high chair… */
  note: z.string().trim().max(500).optional(),
  /** A table the guest picked on the floor plan (when the outlet allows it). */
  tableId: z.string().min(1).max(40).optional(),
});
export type StorefrontBookingDto = z.infer<typeof storefrontBookingSchema>;

export const storefrontOrderSchema = z.object({
  branchId: z.string().min(1),
  type: z.enum(["DELIVERY", "TAKEAWAY"]),
  payment: z.enum(["PAY_NOW", "COD"]),
  notes: z.string().trim().max(300).optional(),
  scheduledFor: z.coerce.date().optional(),
  delivery: z
    .object({
      address: z.string().trim().min(5).max(300),
      pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit pincode"),
      label: z.string().trim().max(20).optional(),
      save: z.boolean().optional(),
    })
    .optional(),
  loyaltyPoints: z.coerce.number().int().min(0).optional(),
  loyaltyRewardId: z.string().optional(),
  couponCode: z.string().trim().min(3).max(24).optional(),
  clientRequestId: z.string().max(64).optional(),
  items: z
    .array(
      cartItemSchema.extend({ quantity: z.number().int().positive().max(50) }).omit({
        customPrice: true,
        customLabel: true,
      }),
    )
    .min(1)
    .max(50),
});
export type StorefrontOrderDto = z.infer<typeof storefrontOrderSchema>;

export const storefrontProfileSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  email: z.string().trim().email().max(120).optional().nullable(),
  birthday: z.coerce.date().optional().nullable(),
  anniversary: z.coerce.date().optional().nullable(),
  referralCode: z.string().trim().max(20).optional(),
});
export type StorefrontProfileDto = z.infer<typeof storefrontProfileSchema>;

export const STOREFRONT_MODES = ["FREE", "ADMIN_ONLY", "ONE_TIME", "MONTHLY"] as const;
