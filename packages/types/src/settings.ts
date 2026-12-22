import { z } from "zod";

// The restaurant's brand name renders in the app shell's top-of-sidebar
// header (fixed-width column, next to the logo) — a name much past this
// starts wrapping/truncating there, so the settings form enforces the same
// limit the layout was built around rather than letting it overflow.
export const RESTAURANT_NAME_MAX_LENGTH = 40;

export const restaurantSettingsSchema = z.object({
  name: z.string().min(1).max(RESTAURANT_NAME_MAX_LENGTH).optional(),
  legalName: z.string().optional(),
  // Shown in place of the product logo in the app shell header and on the
  // login screen once set. Square, ~256x256px+ PNG/SVG with a transparent
  // background reads best in that slot — see the settings page hint text.
  logoUrl: z.string().max(2048).optional().nullable(),
  currency: z.string().optional(),
  timezone: z.string().optional(),
  // UPI id such as "name@okbank" (VPA format per NPCI: handle@psp).
  upiVpa: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$/, "Enter a valid UPI id like name@bank")
    .optional()
    .nullable(),
  upiPayeeName: z.string().trim().max(60).optional().nullable(),
  // Last line printed on every bill.
  receiptFooter: z.string().trim().max(120).optional().nullable(),
  loyaltyPointValue: z.coerce.number().min(0).optional(),
  loyaltyEarnPerCurrency: z.coerce.number().int().positive().optional(),
});
export type RestaurantSettingsDto = z.infer<typeof restaurantSettingsSchema>;

import { TAX_MODES, TAX_REGIMES } from "./tax";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");

/** "HH:MM" → minutes after midnight. */
export function toMinutes(hhmmValue: string): number {
  const [h, m] = hhmmValue.split(":").map(Number);
  return h * 60 + m;
}

/** One day's opening hours; close earlier than open = closes after midnight. */
export const dayHoursSchema = z.object({
  open: hhmm.nullable(),
  close: hhmm.nullable(),
  closed: z.boolean().default(false),
});
export type DayHours = z.infer<typeof dayHoursSchema>;
export type DayHoursOverride = DayHours & { date: string; note?: string };

/** Which guest QR codes the location check applies to. */
export const GEOFENCE_SCOPES = ["BOTH", "TABLE", "TAKEAWAY"] as const;
export type GeofenceScope = (typeof GEOFENCE_SCOPES)[number];

/** Great-circle distance in metres between two lat/lng points (haversine). */
export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A guest's phone location, sent with QR orders when the branch asks for it. */
export const guestLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** Reported accuracy radius in metres. */
  accuracy: z.number().min(0).max(100_000).optional(),
});
export type GuestLocation = z.infer<typeof guestLocationSchema>;

export const branchSettingsSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  gstNumber: z.string().optional(),
  // Multi-region tax config — see tax.ts for the regime presets this
  // pairs with (label, default mode, CGST/SGST split).
  country: z.string().length(2).optional(),
  taxRegime: z.enum(TAX_REGIMES).optional(),
  taxMode: z.enum(TAX_MODES).optional(),
  taxLabel: z.string().max(30).optional().nullable(),
  taxId: z.string().max(50).optional().nullable(),
  // Online order / table-booking handling (false = staff accept manually).
  autoConfirmOrders: z.boolean().optional(),
  autoConfirmReservations: z.boolean().optional(),
  // Table-QR orders are paid by UPI first and accepted once the money arrives.
  qrPayFirst: z.boolean().optional(),
  // Guests ordering by QR confirm their number with a WhatsApp code.
  qrOtpRequired: z.boolean().optional(),
  // Table QR asks the guest's name and number before ordering.
  qrCollectGuestInfo: z.boolean().optional(),
  // Takeaway charge: a flat amount per takeaway invoice (on top of any
  // per-item / per-category charges), and whether delivery orders pay it too.
  takeawayChargePerOrder: z.number().min(0).max(100000).optional(),
  takeawayChargeOnDelivery: z.boolean().optional(),
  // Token number on every order: big on the KOT, on the bill, plus a token slip.
  tokenEnabled: z.boolean().optional(),
  // Self-service kiosk: which service-mode buttons the start screen offers.
  kioskDineInEnabled: z.boolean().optional(),
  kioskTakeawayEnabled: z.boolean().optional(),
  // Thermal printer (direct ESC/POS): paper, code page and column override.
  printerPaperWidthMm: z.union([z.literal(58), z.literal(80)]).optional(),
  printerCodepage: z.enum(["CP437", "CP850", "CP858", "CP1252"]).optional(),
  printerColumns: z.number().int().min(20).max(64).nullable().optional(),
  // How the server reaches the thermal printer: USB attached to the server,
  // or a network printer (raw ESC/POS over TCP, normally port 9100).
  printerConnection: z.enum(["USB", "NETWORK"]).optional(),
  printerHost: z
    .string()
    .trim()
    .max(253)
    .regex(/^[A-Za-z0-9.-]+$/, "Use an IP address or host name")
    .nullable()
    .optional(),
  printerPort: z.number().int().min(1).max(65535).optional(),
  // Business day: reports cut at dayEndTime (00:00–12:00), plus opening hours.
  dayEndTime: hhmm
    .refine((v) => toMinutes(v) <= 12 * 60, "The day can end between 00:00 and 12:00 (noon)")
    .optional(),
  weeklyHours: z.array(dayHoursSchema).length(7).nullable().optional(),
  hoursOverrides: z
    .array(dayHoursSchema.extend({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().trim().max(80).optional() }))
    .max(100, "Up to 100 special days")
    .refine((v) => new Set(v.map((d) => d.date)).size === v.length, "Each special day only once")
    .nullable()
    .optional(),
  // QR ordering only from inside the restaurant (by the guest's phone location).
  geoFenceEnabled: z.boolean().optional(),
  geoLat: z.number().min(-90).max(90).nullable().optional(),
  geoLng: z.number().min(-180).max(180).nullable().optional(),
  geoRadiusM: z.number().int().min(20, "At least 20 m").max(5000, "At most 5 km").optional(),
  geoFenceScope: z.enum(GEOFENCE_SCOPES).optional(),
});
export type BranchSettingsDto = z.infer<typeof branchSettingsSchema>;
