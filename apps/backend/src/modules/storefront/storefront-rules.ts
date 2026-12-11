import { hoursOn, localDate, localMinuteAndDay, type BusinessDayRules } from '../../common/time';

const toMin = (hhmm: string | null | undefined) => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

function prevDate(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Whether a branch is open at `now`, from its weekly hours / special days.
 * A day that closes after midnight (18:00–02:00) still counts at 01:00 the
 * next morning. No hours set at all = always open.
 */
export function openState(
  rules: BusinessDayRules,
  tz: string,
  now: Date = new Date(),
): { open: boolean; known: boolean; today: { open: string; close: string } | null } {
  if (!rules.weeklyHours?.length && !Object.keys(rules.overrides ?? {}).length) {
    return { open: true, known: false, today: null };
  }
  const date = localDate(now, tz);
  const { minute } = localMinuteAndDay(now, tz);
  const today = hoursOn(date, rules);
  const within = (h: typeof today, m: number, sameDay: boolean) => {
    if (!h || h.closed) return false;
    const o = toMin(h.open);
    const c = toMin(h.close);
    if (o === null || c === null) return false;
    if (c > o) return sameDay && m >= o && m < c;
    // Closes after midnight.
    return sameDay ? m >= o : m < c;
  };
  const open = within(today, minute, true) || within(hoursOn(prevDate(date), rules), minute, false);
  return {
    open,
    known: true,
    today:
      today && !today.closed && today.open && today.close
        ? { open: today.open, close: today.close }
        : null,
  };
}

/** Which payment the customer may use, from the branch setting and UPI setup. */
export function paymentOptions(payMode: string, hasUpi: boolean) {
  const payNow = hasUpi && (payMode === 'PAY_FIRST' || payMode === 'BOTH');
  // Pay-first without a UPI id can't collect anything up front: fall back to COD.
  const cod = payMode === 'COD' || payMode === 'BOTH' || !payNow;
  return { payNow, cod };
}

/** A URL-safe slug from a restaurant name: "Café Mocha & Co" → "cafe-mocha-co". */
export function slugify(name: string) {
  const s = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return s.length >= 3 ? s : `${s || 'store'}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Slugs that would clash with app routes or confuse customers. */
export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'demo', 'login', 'signup', 'store', 'stores', 'static',
  'settings', 'help', 'support', 'order', 'orders', 'menu', 'www', 'templates',
]);
