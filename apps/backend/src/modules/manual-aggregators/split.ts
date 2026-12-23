// Food-app orders entered by hand: how a paid bill splits between the app
// and the restaurant, and an item's price on an app. Pure, so it is tested
// without a database.

export function round2(v: number) {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/** GST rate the apps charge on their commission. */
export const COMMISSION_GST_PCT = 18;

export interface AppTerms {
  commissionPct: number;
  gstOnCommission: boolean;
  fixedFee: number;
  gstByAggregator: boolean;
}

export interface AppSplit {
  /** What the customer paid on the app (the bill, without any tip). */
  invoice: number;
  /** The bill's GST the app collects and pays itself (section 9(5)). */
  taxRetained: number;
  commission: number;
  commissionTax: number;
  fee: number;
  /** What the app should pay the restaurant for this order. */
  expectedPayout: number;
}

/**
 * Commission is a % of the food value (the bill without its GST). The app
 * keeps its commission, GST on it, its fixed fee and, under section 9(5),
 * the bill's GST; the rest is the restaurant's payout.
 */
export function splitBill(
  bill: { totalAmount: number; taxAmount: number; tipAmount?: number },
  t: AppTerms,
): AppSplit {
  const invoice = round2(bill.totalAmount - (bill.tipAmount ?? 0));
  const tax = Math.min(Math.max(bill.taxAmount, 0), invoice);
  const foodValue = round2(invoice - tax);
  const commission = round2((foodValue * t.commissionPct) / 100);
  const commissionTax = t.gstOnCommission
    ? round2((commission * COMMISSION_GST_PCT) / 100)
    : 0;
  const fee = invoice > 0 ? round2(t.fixedFee) : 0;
  const taxRetained = t.gstByAggregator ? round2(tax) : 0;
  return {
    invoice,
    taxRetained,
    commission,
    commissionTax,
    fee,
    expectedPayout: round2(
      invoice - taxRetained - commission - commissionTax - fee,
    ),
  };
}

export interface PricedItem {
  price: unknown;
  halfPrice: unknown;
  variants: unknown;
}

/**
 * The item as sold on an app: its app price replaces the normal (full)
 * price, and half portions / kinds (Plain / Butter...) move by the same
 * ratio, so a ₹200 dish at ₹240 on the app has its ₹120 half at ₹144.
 */
export function withAppPrice<T extends PricedItem>(
  item: T,
  appPrice: number | null | undefined,
): T {
  if (appPrice == null) return item;
  const base = Number(item.price);
  const ratio = base > 0 ? appPrice / base : 1;
  const scale = (v: number) => round2(v * ratio);
  const variants = Array.isArray(item.variants)
    ? (item.variants as { name: string; price: number }[]).map((v) => ({
        ...v,
        price: scale(Number(v.price)),
      }))
    : item.variants;
  return {
    ...item,
    price: appPrice,
    halfPrice:
      item.halfPrice == null ? item.halfPrice : scale(Number(item.halfPrice)),
    variants,
  };
}

/** The split saved on a food-app order when it is paid. */
export function appSplitFields(
  bill: { totalDue: number; taxAmount: number; tipAmount: number },
  app: {
    commissionPct: unknown;
    gstOnCommission: boolean;
    fixedFee: unknown;
    gstByAggregator: boolean;
  },
) {
  const s = splitBill(
    {
      totalAmount: bill.totalDue,
      taxAmount: bill.taxAmount,
      tipAmount: bill.tipAmount,
    },
    {
      commissionPct: Number(app.commissionPct),
      gstOnCommission: app.gstOnCommission,
      fixedFee: Number(app.fixedFee),
      gstByAggregator: app.gstByAggregator,
    },
  );
  return {
    aggCommission: s.commission,
    aggCommissionTax: s.commissionTax,
    aggFee: s.fee,
    aggTaxRetained: s.taxRetained,
    aggExpectedPayout: s.expectedPayout,
  };
}
