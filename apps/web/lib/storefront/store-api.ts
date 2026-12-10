// Client for the public storefront API. Customers carry a shopper token
// (Bearer), never the staff session cookie.
import { ApiError } from "@/lib/api";

export async function storeFetch<T>(
  slug: string,
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const res = await fetch(`/api/v1/public/store/${encodeURIComponent(slug)}${path}`, {
    method: opts.method ?? "GET",
    credentials: "omit",
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: res.statusText }));
    const msg = Array.isArray(body.message) ? body.message.join(", ") : body.message;
    throw new ApiError(msg ?? "Request failed", res.status, body.issues);
  }
  return res.json();
}

export interface StoreMember {
  customer: {
    id: string;
    name: string | null;
    phone: string | null;
    points: number;
    wallet: number;
    lifetimeSpend: number;
    visitCount: number;
    referralCode: string | null;
  };
  program: {
    enabled: boolean;
    name: string;
    mode: "POINTS" | "CASHBACK";
    pointValue: number;
    earnPerCurrency: number;
    cashbackPercent: number;
    minPointsToRedeem: number;
    maxRedeemPercent: number;
    referrerBonus: number;
    refereeBonus: number;
  };
  pointsWorth: number;
  expiringSoon: number;
  tier: { id: string; name: string; color: string; earnMultiplier: number; perks?: string | null } | null;
  next: { tier: { name: string }; spendNeeded: number | null; visitsNeeded: number | null } | null;
  rewards: { id: string; name: string; description: string | null; pointsCost: number; value: number; affordable: boolean }[];
  history: { id: string; type: string; points: number; amount: number; note: string | null; createdAt: string }[];
}

export interface StoreMe {
  name: string;
  phone: string;
  email: string | null;
  birthday: string | null;
  anniversary: string | null;
  verified: boolean;
  addresses: { label?: string; address: string; pincode: string }[];
  loyalty: StoreMember | null;
}

export interface StoreOrderStatus {
  id: string;
  orderNumber: string;
  token: number | null;
  type: "DELIVERY" | "TAKEAWAY";
  status: string;
  acceptance: string;
  deliveryStatus: string | null;
  deliveryEtaAt: string | null;
  deliveryAddress: string | null;
  scheduledFor: string | null;
  createdAt: string;
  payFirst: boolean;
  guestPaidAt: string | null;
  branch: { id: string; name: string; phone: string | null };
  items: { id: string; nameSnapshot: string; quantity: number; lineTotal: number; status: string }[];
  bill: {
    subtotal: number;
    discountAmount: number;
    couponCode: string | null;
    promotionName: string | null;
    loyaltyPointsRedeemed: number;
    loyaltyDiscountAmount: number;
    taxAmount: number;
    deliveryFee: number;
    takeawayCharge: number;
    totalDue: number;
    balanceDue: number;
  } | null;
  pointsEarned: number;
  upi: { vpa: string; payeeName: string } | null;
}

export const TIER_COLORS: Record<string, string> = {
  bronze: "linear-gradient(135deg,#a97142,#e0a96d)",
  silver: "linear-gradient(135deg,#9ea7b3,#e3e8ee)",
  gold: "linear-gradient(135deg,#c8961e,#f6d77a)",
  platinum: "linear-gradient(135deg,#6b7a8f,#cfd8e3)",
  diamond: "linear-gradient(135deg,#5ab3e8,#c8ecff)",
  emerald: "linear-gradient(135deg,#0f8a5f,#7fe0b5)",
  ruby: "linear-gradient(135deg,#a0153e,#f37a9b)",
  gray: "linear-gradient(135deg,#888,#ccc)",
};
