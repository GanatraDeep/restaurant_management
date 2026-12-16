import { addDaysToDate, localMinuteAndDay } from '../../common/time';

export interface SeriesPoint {
  /** "18:00–19:00" for hours, "YYYY-MM-DD" for days. */
  key: string;
  amount: number;
  orders: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, '0');

/** "HH:00–HH:00", the same labels the Sales by hour report uses. */
export const hourLabel = (h: number) => `${pad(h)}:00–${pad((h + 1) % 24)}:00`;

/**
 * Sales per hour of one business day, in the same shape as the Sales by
 * hour report (bucketed by the local hour the order was placed). Hours run
 * from the day's start, so a late night (00:00–02:00) comes after the
 * evening rather than before the morning. Quiet hours between the first
 * and last busy hour show 0; the rest are left out.
 */
export function hourlySeries(
  orders: { createdAt: Date; amount: number }[],
  tz: string,
  dayStartHour: number,
): SeriesPoint[] {
  const hours = Array.from({ length: 24 }, () => ({ n: 0, amount: 0 }));
  for (const o of orders) {
    const { minute } = localMinuteAndDay(o.createdAt, tz);
    const h = hours[Math.floor(minute / 60)];
    h.n++;
    h.amount += o.amount;
  }
  const ordered = Array.from({ length: 24 }, (_, i) => (dayStartHour + i) % 24);
  const busy = ordered.flatMap((h, i) => (hours[h].n ? [i] : []));
  if (!busy.length) return [];
  return ordered.slice(busy[0], busy[busy.length - 1] + 1).map((h) => ({
    key: hourLabel(h),
    amount: round2(hours[h].amount),
    orders: hours[h].n,
  }));
}

/** Sales per business day from..to inclusive; days with no sales show 0. */
export function dailySeries(
  orders: { day: string; amount: number }[],
  from: string,
  to: string,
): SeriesPoint[] {
  const by = new Map<string, { n: number; amount: number }>();
  for (let d = from; d <= to; d = addDaysToDate(d, 1))
    by.set(d, { n: 0, amount: 0 });
  for (const o of orders) {
    const row = by.get(o.day);
    if (!row) continue;
    row.n++;
    row.amount += o.amount;
  }
  return [...by.entries()].map(([key, r]) => ({
    key,
    amount: round2(r.amount),
    orders: r.n,
  }));
}

/** Validates a dashboard period; defaults to today when both are missing. */
export function parsePeriod(
  from: string | undefined,
  to: string | undefined,
  today: string,
): { from: string; to: string } | string {
  const f = from || to || today;
  const t = to || from || today;
  for (const d of [f, t]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))
      return 'from and to must be YYYY-MM-DD';
  }
  if (t < f) return '"to" cannot be before "from"';
  if (Date.parse(t) - Date.parse(f) > 366 * 86_400_000)
    return 'Choose a range of at most one year';
  return { from: f, to: t };
}

export const PERIOD_PRESETS = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisMonth',
  'lastMonth',
] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

/** A preset as business dates, counted from the branch's business today. */
export function presetRange(
  preset: PeriodPreset,
  today: string,
): { from: string; to: string } {
  const monthStart = `${today.slice(0, 8)}01`;
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = addDaysToDate(today, -1);
      return { from: y, to: y };
    }
    case 'last7':
      return { from: addDaysToDate(today, -6), to: today };
    case 'last30':
      return { from: addDaysToDate(today, -29), to: today };
    case 'thisMonth':
      return { from: monthStart, to: today };
    case 'lastMonth': {
      const end = addDaysToDate(monthStart, -1);
      return { from: `${end.slice(0, 8)}01`, to: end };
    }
  }
}
