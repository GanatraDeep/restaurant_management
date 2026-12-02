// Timezone-aware day boundaries. A "day" in a report means the restaurant's
// local calendar day, not UTC — for an IST restaurant UTC midnight lands at
// 05:30 local, which would split an evening's sales across two report days.

/** Offset (ms) of `tz` from UTC at the given instant: local wall time - UTC. */
function offsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** The instant a local calendar date (YYYY-MM-DD) begins in `tz`. */
export function zonedDayStart(date: string, tz: string): Date {
  const wall = Date.parse(`${date}T00:00:00Z`);
  // Two passes settle the offset correctly across DST transitions.
  const first = wall - offsetMs(wall, tz);
  return new Date(wall - offsetMs(first, tz));
}

export function addDaysToDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** Half-open [from, to) range covering local dates from..to inclusive. */
export function zonedRange(from: string, to: string, tz: string) {
  return {
    gte: zonedDayStart(from, tz),
    lt: zonedDayStart(addDaysToDate(to, 1), tz),
  };
}

/** The local calendar date (YYYY-MM-DD) of an instant in `tz`. */
export function localDate(instant: Date, tz: string): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
  return p; // en-CA formats as YYYY-MM-DD
}

/** Minutes since local midnight and ISO weekday-agnostic day index (0=Sun). */
export function localMinuteAndDay(instant: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    minute: Number(get('hour')) * 60 + Number(get('minute')),
    day: days.indexOf(get('weekday')),
  };
}

// ─── Business day (shift timings) ─────────────────────────────────────────
//
// A restaurant's "day" for reports often runs past midnight: open 11:00,
// close 00:30, and a busy Sunday till 03:00. Business day D runs from
// boundary(D) to boundary(D + 1), where boundary(D) is a time on the
// morning of calendar date D: the standard day end, pushed later when the
// previous day closed after that (never past day D's own opening time).

export interface DayHoursRule {
  open: string | null;
  close: string | null;
  closed?: boolean;
}

export interface BusinessDayRules {
  /** Standard day end "HH:MM" (00:00–12:00); "00:00" = calendar days. */
  dayEndTime: string;
  /** Sun..Sat opening hours, or null. */
  weeklyHours?: (DayHoursRule | null)[] | null;
  /** One-off days by date (YYYY-MM-DD). */
  overrides?: Record<string, DayHoursRule> | null;
}

const NOON = 12 * 60;

function minutesOf(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The opening hours that apply on a calendar date (override, else weekly). */
export function hoursOn(
  date: string,
  rules: BusinessDayRules,
): DayHoursRule | null {
  return (
    rules.overrides?.[date] ?? rules.weeklyHours?.[weekdayOf(date)] ?? null
  );
}

/** Minutes after local midnight of `date` at which business day `date` begins. */
export function businessDayBoundary(
  date: string,
  rules: BusinessDayRules,
): number {
  let boundary = Math.min(minutesOf(rules.dayEndTime) ?? 0, NOON);
  const prev = hoursOn(addDaysToDate(date, -1), rules);
  const open = minutesOf(prev?.open);
  const close = minutesOf(prev?.close);
  // The day before closed after midnight (close earlier than open, or an
  // early-morning close with no opening time given).
  if (
    prev &&
    !prev.closed &&
    close != null &&
    close <= NOON &&
    (open == null || close < open)
  ) {
    boundary = Math.max(boundary, close);
  }
  const today = hoursOn(date, rules);
  const todayOpen = minutesOf(today?.open);
  if (today && !today.closed && todayOpen != null && todayOpen < boundary) {
    boundary = Math.max(todayOpen, minutesOf(rules.dayEndTime) ?? 0);
  }
  return boundary;
}

/** The instant business day `date` begins. */
export function businessDayStart(
  date: string,
  tz: string,
  rules: BusinessDayRules,
): Date {
  const minutes = businessDayBoundary(date, rules);
  if (!minutes) return zonedDayStart(date, tz);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  // Resolve the wall time in `tz` (DST-safe, same two-pass trick).
  const wall = Date.parse(`${date}T${hh}:${mm}:00Z`);
  const first = wall - offsetMs(wall, tz);
  return new Date(wall - offsetMs(first, tz));
}

/** Half-open range covering business days from..to inclusive. */
export function businessRange(
  from: string,
  to: string,
  tz: string,
  rules: BusinessDayRules,
) {
  return {
    gte: businessDayStart(from, tz, rules),
    lt: businessDayStart(addDaysToDate(to, 1), tz, rules),
  };
}

/** The business day (YYYY-MM-DD) an instant belongs to. */
export function businessDate(
  instant: Date,
  tz: string,
  rules: BusinessDayRules,
): string {
  const d = localDate(instant, tz);
  return instant < businessDayStart(d, tz, rules) ? addDaysToDate(d, -1) : d;
}
