// Storefront website pricing (TERMS mode): a monthly price, sold only as
// fixed terms (e.g. 6 months / 1 year), as a top-up on the POS plan. Every
// figure comes from PlatformSettings so the super admin can change it.

export interface StorefrontTerm {
  months: number;
  /** What the term costs (paise). */
  priceMinor: number;
  /** Effective price per month (paise), for "₹599 / month" labels. */
  perMonthMinor: number;
  label: string;
}

export const DEFAULT_STOREFRONT_TERMS = [{ months: 6 }, { months: 12 }];

export function termLabel(months: number): string {
  if (months % 12 === 0) {
    const years = months / 12;
    return years === 1 ? '1 year' : `${years} years`;
  }
  return months === 1 ? '1 month' : `${months} months`;
}

/**
 * The terms on sale. Each stored entry is {months, priceMinor?}; without a
 * price it costs the monthly price x months. Bad entries are dropped, and
 * the list is sorted shortest first with one entry per length.
 */
export function storefrontTerms(
  raw: unknown,
  monthlyMinor: number,
): StorefrontTerm[] {
  const list = Array.isArray(raw) ? raw : DEFAULT_STOREFRONT_TERMS;
  const seen = new Set<number>();
  const terms: StorefrontTerm[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const months = Number((entry as { months?: unknown }).months);
    if (!Number.isInteger(months) || months < 1 || months > 60) continue;
    if (seen.has(months)) continue;
    const own = (entry as { priceMinor?: unknown }).priceMinor;
    const priceMinor =
      typeof own === 'number' && Number.isInteger(own) && own > 0
        ? own
        : monthlyMinor * months;
    if (!(priceMinor > 0)) continue;
    seen.add(months);
    terms.push({
      months,
      priceMinor,
      perMonthMinor: Math.round(priceMinor / months),
      label: termLabel(months),
    });
  }
  return terms.sort((a, b) => a.months - b.months);
}

/** "a 6-month or 1-year plan" — for the trial notice. */
export function termChoices(terms: Pick<StorefrontTerm, 'months'>[]): string {
  const names = terms.map((t) =>
    t.months % 12 === 0 ? `${t.months / 12}-year` : `${t.months}-month`,
  );
  if (names.length === 0) return 'a paid plan';
  const phrase =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
  return `a ${phrase} plan`;
}

/**
 * When a bought term ends: it starts at the latest of now, the end of the
 * current paid period and the end of a running free trial (nothing is lost
 * by buying early), and runs for the term's months.
 */
export function termEnd(
  now: Date,
  months: number,
  paidUntil: Date | null,
  trialEndsAt: Date | null,
): Date {
  let from = now;
  if (paidUntil && paidUntil > from) from = paidUntil;
  if (trialEndsAt && trialEndsAt > from) from = trialEndsAt;
  const end = new Date(from);
  end.setMonth(end.getMonth() + months);
  return end;
}
