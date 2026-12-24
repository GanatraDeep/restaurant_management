// Pure helpers for the payment step. The server prices the bill and validates
// every payment; these only decide what to show and what to send, so the
// screen and the printed bill never disagree about change or balance.
import { round2 } from "./pricing-preview.ts";

export type PayMethod = "CASH" | "CARD" | "UPI" | "OTHER" | string;

export interface PaymentPlan {
  /** False when there is nothing sensible to record (zero, negative, NaN). */
  valid: boolean;
  /** Amount applied to the bill. */
  applied: number;
  /** Cash handed over, only when it exceeds what is applied. */
  tendered?: number;
  /** Change to give back. */
  change: number;
  /** Balance left on the bill after this payment. */
  balanceAfter: number;
  /** This payment does not settle the bill. */
  partial: boolean;
  /** A non-cash amount above the balance was cut back to it. */
  clamped: boolean;
}

/**
 * What one payment entry means. `entered` is what the cashier typed (null =
 * they left it blank, meaning "the whole balance"). Cash may exceed the
 * balance - the rest is change. Any other method is capped at the balance,
 * because a card or UPI payment cannot be over-tendered.
 */
export function planPayment(input: {
  remaining: number;
  entered: number | null;
  method: PayMethod;
}): PaymentPlan {
  const remaining = round2(Math.max(input.remaining, 0));
  const amount = round2(input.entered ?? remaining);
  if (!Number.isFinite(amount) || (amount <= 0 && remaining > 0)) {
    return { valid: false, applied: 0, change: 0, balanceAfter: remaining, partial: false, clamped: false };
  }
  const applied = round2(Math.min(amount, remaining));
  const over = round2(amount - remaining);
  const isCash = input.method === "CASH";
  const change = isCash && over > 0 ? over : 0;
  const balanceAfter = round2(remaining - applied);
  return {
    valid: true,
    applied,
    tendered: change > 0 ? amount : undefined,
    change,
    balanceAfter,
    partial: balanceAfter > 0,
    clamped: !isCash && over > 0,
  };
}

/** "10% (₹20.00)" - the discount as both percentage and amount. */
export function discountSummary(
  discountPercent: number,
  discountAmount: number,
  format: (n: number) => string,
): string {
  const pct = Number.isInteger(discountPercent) ? String(discountPercent) : discountPercent.toFixed(2);
  return `${pct}% (${format(discountAmount)})`;
}

/** Parse a money input; blank means "not entered" (null), junk is NaN. */
export function parseMoney(value: string): number | null {
  const t = value.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? round2(n) : Number.NaN;
}

export interface SplitLine {
  method: PayMethod;
  /** What the cashier typed; null = left blank. */
  entered: number | null;
}

export interface SplitPlan {
  valid: boolean;
  /** Why it can't be recorded, for the screen. */
  error?: string;
  /** What to send: one payment per line that pays something. */
  payments: { method: PayMethod; amount: number; tendered?: number }[];
  /** Applied to the bill across all lines. */
  applied: number;
  change: number;
  balanceAfter: number;
  partial: boolean;
  /** What the blank last line will pay (shown as its placeholder). */
  rest: number;
}

/**
 * Several methods for one bill, e.g. ₹100 UPI + ₹50 cash. A blank last line
 * takes whatever is left; other blank lines pay nothing. Card / UPI / other
 * lines together can't exceed the balance (they can't be over-tendered);
 * cash may, and the excess is change - it comes off the cash lines only.
 */
export function planSplit(input: { remaining: number; lines: SplitLine[] }): SplitPlan {
  const remaining = round2(Math.max(input.remaining, 0));
  const fail = (error: string, rest = 0): SplitPlan => ({
    valid: false, error, payments: [], applied: 0, change: 0, balanceAfter: remaining, partial: false, rest,
  });
  const last = input.lines.length - 1;
  const typed = input.lines.map((l) => l.entered);
  if (typed.some((n) => n !== null && (!Number.isFinite(n) || n < 0))) return fail("Enter a valid amount on each line");
  const typedSum = round2(typed.reduce<number>((s, n) => s + (n ?? 0), 0));
  const rest = round2(Math.max(remaining - typedSum, 0));
  const amounts = typed.map((n, i) => (n !== null ? round2(n) : i === last ? rest : 0));

  const nonCash = round2(amounts.reduce((s, a, i) => s + (input.lines[i].method === "CASH" ? 0 : a), 0));
  if (nonCash > remaining) {
    return fail(`Card / UPI / other add up to more than the ${remaining} due`, rest);
  }
  // Cash covers what non-cash leaves; anything above that is change.
  let cashRoom = round2(remaining - nonCash);
  let change = 0;
  const payments: SplitPlan["payments"] = [];
  amounts.forEach((a, i) => {
    if (!(a > 0)) return;
    const method = input.lines[i].method;
    if (method !== "CASH") {
      payments.push({ method, amount: a });
      return;
    }
    const applied = round2(Math.min(a, cashRoom));
    cashRoom = round2(cashRoom - applied);
    const over = round2(a - applied);
    change = round2(change + over);
    if (applied > 0) payments.push({ method, amount: applied, ...(over > 0 ? { tendered: a } : {}) });
  });
  if (change > 0 && !payments.some((p) => p.method === "CASH")) {
    // All the cash was surplus: nothing to apply it to.
    return fail(`Card / UPI / other already cover the bill`, rest);
  }
  const applied = round2(payments.reduce((s, p) => s + p.amount, 0));
  if (!(applied > 0) && remaining > 0) return fail("Enter an amount", rest);
  const balanceAfter = round2(remaining - applied);
  return { valid: true, payments, applied, change, balanceAfter, partial: balanceAfter > 0, rest };
}

const METHOD_LABELS: Record<string, string> = {
  CASH: "Cash",
  CARD: "Card",
  UPI: "UPI",
  WALLET: "Wallet",
  BANK_TRANSFER: "Bank transfer",
  GIFT_CARD: "Gift card",
  STORE_CREDIT: "Store credit",
  OTHER: "Other",
  AGGREGATOR: "Paid via food app",
};

export function paymentMethodLabel(method: string): string {
  return METHOD_LABELS[method] ?? method;
}

export interface PaymentBreakdown {
  lines: { id: string; at: string | null; method: string; label: string; amount: number }[];
  paid: number;
  notPaid: number;
}

/**
 * "Part payment details" for one bill: each payment taken (oldest first) and
 * what is still not paid against the bill total.
 */
export function paymentBreakdown(
  payments: { id: string; method: string; amount: string | number; createdAt?: string | null }[],
  total: string | number,
): PaymentBreakdown {
  const lines = [...payments]
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""))
    .map((p) => ({
      id: p.id,
      at: p.createdAt ?? null,
      method: p.method,
      label: `Paid via ${paymentMethodLabel(p.method)}`,
      amount: round2(Number(p.amount) || 0),
    }));
  const paid = round2(lines.reduce((s, l) => s + l.amount, 0));
  return { lines, paid, notPaid: round2(Math.max((Number(total) || 0) - paid, 0)) };
}
