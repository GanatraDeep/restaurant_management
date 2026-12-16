// Shapes of the public storefront API (apps/backend/src/modules/storefront)
// plus pure helpers for the cart and the sign-in kept on the phone.
import type { FoodIconKey } from "./food-icons";
import type { PublicMenuCategory, PublicMenuItem } from "@/components/order/guest-types";
import { getTemplate, type StoreTemplate } from "./templates.ts";

export interface StoreBranch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  delivery: boolean;
  takeaway: boolean;
  paused: boolean;
  /** Takes table bookings from the website. */
  bookings?: boolean;
  bookingNote?: string | null;
  /** Largest party bookable online (two biggest tables); null = no cap. */
  bookingMaxGuests?: number | null;
  /** Guests can pick their table on the floor plan. */
  tablePicker?: boolean;
  open: boolean;
  hoursKnown: boolean;
  todayHours: { open: string; close: string } | null;
  weeklyHours?: unknown;
  payNow: boolean;
  cod: boolean;
  zones: { name: string; fee: number; minOrderAmount: number; etaMinutes: number }[];
  loyalty: {
    name: string;
    mode: "POINTS" | "CASHBACK";
    earnPerCurrency: number;
    pointValue: number;
    cashbackPercent: number;
    signupBonus: number;
    firstOnlineBonus: number;
    referrerBonus: number;
    refereeBonus: number;
  } | null;
}

export interface StoreInfo {
  restaurant: { id: string; name: string; logoUrl: string | null };
  storefront: {
    template: string;
    theme: Record<string, unknown> | null;
    tagline: string | null;
    about: string | null;
    bannerUrl: string | null;
    bannerTitle: string | null;
    bannerSubtitle: string | null;
    announcement: string | null;
    sections: unknown;
    instagram: string | null;
    facebook: string | null;
    whatsapp: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    published?: boolean;
  };
  featured: { id: string; name: string; imageUrl: string | null; price: number; branchId: string; isVeg: boolean; description: string | null }[];
  offers: { code: string; kind?: string; value?: number; minOrderAmount?: number; maxDiscount?: number | null; text?: string; note?: string | null; branchId?: string }[];
  otpEnabled: boolean;
  branches: StoreBranch[];
}

export type StoreMenu = { categories: PublicMenuCategory[] };

export interface StoreCartLine {
  key: string;
  menuItemId: string;
  name: string;
  label: string;
  unitPrice: number;
  quantity: number;
  modifierIds: string[];
  portion?: "HALF" | "FULL";
  variant?: string;
  note?: string;
  icon?: FoodIconKey;
}

export function lineKey(l: Pick<StoreCartLine, "menuItemId" | "modifierIds" | "portion" | "variant">) {
  return [l.menuItemId, [...l.modifierIds].sort().join(","), l.portion ?? "", l.variant ?? ""].join("|");
}

/** Adds a line, or one more of an identical line. */
export function addToCart(cart: StoreCartLine[], line: Omit<StoreCartLine, "key" | "quantity">, qty = 1): StoreCartLine[] {
  const key = lineKey(line);
  const existing = cart.find((l) => l.key === key);
  if (existing) return cart.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + qty) } : l));
  return [...cart, { ...line, key, quantity: qty }];
}

export function setQty(cart: StoreCartLine[], key: string, qty: number): StoreCartLine[] {
  if (qty <= 0) return cart.filter((l) => l.key !== key);
  return cart.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, qty) } : l));
}

export function cartTotals(cart: StoreCartLine[]) {
  const count = cart.reduce((s, l) => s + l.quantity, 0);
  const subtotal = Math.round(cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0) * 100) / 100;
  return { count, subtotal };
}

/** How many of a menu item are in the cart (all its option combinations). */
export function qtyOfItem(cart: StoreCartLine[], menuItemId: string) {
  return cart.filter((l) => l.menuItemId === menuItemId).reduce((s, l) => s + l.quantity, 0);
}

/** An item needs the option picker when it has choices to make. */
export function needsPicker(item: Pick<PublicMenuItem, "modifierGroups" | "halfPrice" | "variants">) {
  return item.modifierGroups.length > 0 || !!item.halfPrice || (item.variants?.length ?? 0) > 0;
}

/** Order type choices for a branch, in the customer's preferred order. */
export function serviceTypes(b: Pick<StoreBranch, "delivery" | "takeaway">): ("DELIVERY" | "TAKEAWAY")[] {
  return [...(b.delivery ? (["DELIVERY"] as const) : []), ...(b.takeaway ? (["TAKEAWAY"] as const) : [])];
}

// --- Sign-in kept on the phone ----------------------------------------------

export interface ShopperSession {
  token: string;
  name: string;
  phone: string;
}

export const sessionKey = (slug: string) => `fcartel:shop:${slug}`;
export const cartKey = (slug: string, branchId: string) => `fcartel:shopcart:${slug}:${branchId}`;

export function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / storage full: the session just won't be remembered.
  }
}

// --- Demo data (template previews) -----------------------------------------

/** Turns a template's demo content into the same shapes the live API returns. */
export function demoStore(template: StoreTemplate): { info: StoreInfo; menu: StoreMenu; icons: Record<string, FoodIconKey> } {
  const icons: Record<string, FoodIconKey> = {};
  const categories: PublicMenuCategory[] = template.demo.categories.map((c, ci) => ({
    id: `demo-c${ci}`,
    name: c.name,
    items: c.items.map((it, ii) => {
      const id = `demo-${template.id}-${ci}-${ii}`;
      icons[id] = it.icon;
      return {
        id,
        name: it.name,
        description: it.description,
        imageUrl: null,
        price: String(it.price),
        halfPrice: null,
        variants: [],
        isVeg: it.veg,
        spiceLevel: "NONE" as const,
        modifierGroups: [],
      };
    }),
  }));
  const popular = template.demo.categories.flatMap((c, ci) =>
    c.items.map((it, ii) => ({ it, id: `demo-${template.id}-${ci}-${ii}` })).filter((x) => x.it.popular),
  );
  const branch: StoreBranch = {
    id: "demo-branch",
    name: "Main outlet",
    address: "12, High Street, Your City",
    phone: "98765 43210",
    delivery: true,
    takeaway: true,
    paused: false,
    bookings: true,
    bookingNote: "Tables are held for 15 minutes after the booked time.",
    bookingMaxGuests: 10,
    tablePicker: true,
    open: true,
    hoursKnown: true,
    todayHours: { open: "11:00", close: "23:00" },
    payNow: true,
    cod: true,
    zones: [{ name: "Nearby", fee: 30, minOrderAmount: 199, etaMinutes: 35 }],
    loyalty: {
      name: `${template.demo.name.split(" ")[0]} Rewards`,
      mode: "POINTS",
      earnPerCurrency: 10,
      pointValue: 1,
      cashbackPercent: 0,
      signupBonus: 50,
      firstOnlineBonus: 25,
      referrerBonus: 100,
      refereeBonus: 50,
    },
  };
  return {
    icons,
    menu: { categories },
    info: {
      restaurant: { id: "demo", name: template.demo.name, logoUrl: null },
      storefront: {
        template: template.id,
        theme: {},
        tagline: template.demo.tagline,
        about: template.demo.about,
        bannerUrl: null,
        bannerTitle: template.demo.bannerTitle,
        bannerSubtitle: template.demo.bannerSubtitle,
        announcement: template.demo.announcement,
        sections: null,
        instagram: "yourrestaurant",
        facebook: null,
        whatsapp: "9876543210",
        contactPhone: "9876543210",
        contactEmail: "hello@example.com",
      },
      featured: popular.map(({ it, id }) => ({
        id,
        name: it.name,
        imageUrl: null,
        price: it.price,
        branchId: "demo-branch",
        isVeg: it.veg,
        description: it.description,
      })),
      offers: template.demo.offers.map((o) => ({ code: o.code, text: o.text })),
      otpEnabled: true,
      branches: [branch],
    },
  };
}

export function templateOf(info: StoreInfo) {
  return getTemplate(info.storefront.template);
}

/** Human text for a coupon from the API. */
export function offerText(o: StoreInfo["offers"][number]) {
  if (o.text) return o.text;
  const min = o.minOrderAmount ? ` on ₹${o.minOrderAmount}+` : "";
  if (o.kind === "PERCENT") return `${o.value}% off${min}${o.maxDiscount ? ` (up to ₹${o.maxDiscount})` : ""}`;
  return `₹${o.value} off${min}`;
}
