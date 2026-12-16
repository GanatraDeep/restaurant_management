import {
  addDaysToDate,
  localDate,
  zonedDayStart,
  type BusinessDayRules,
} from '../../common/time';
import { openState } from './storefront-rules';

/** Website table bookings: 30-minute slots, booked ahead within a month. */
export const BOOKING = {
  slotMinutes: 30,
  /** Earliest a guest can book from now. */
  leadMinutes: 30,
  /** Furthest ahead a guest can book. */
  maxDaysAhead: 30,
  /** Last seating this long before closing. */
  lastSeatingMinutes: 30,
};

const pad = (n: number) => String(n).padStart(2, '0');

/** The instant of a local date + "HH:MM" in `tz`. */
export function bookingInstant(date: string, time: string, tz: string) {
  const [h, m] = time.split(':').map(Number);
  return new Date(zonedDayStart(date, tz).getTime() + (h * 60 + m) * 60_000);
}

/**
 * Why a guest can't book this slot, or null when they can. Open hours come
 * from the outlet's weekly hours / special days; with none set every slot
 * is fine. A day that closes after midnight keeps its late slots.
 */
export function bookingProblem(
  rules: BusinessDayRules,
  tz: string,
  date: string,
  time: string,
  now: Date = new Date(),
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
    return 'Pick a valid date';
  const [h, m] = time.split(':').map(Number);
  if (!/^\d{2}:\d{2}$/.test(time) || h > 23 || m > 59)
    return 'Pick a valid time';
  const at = bookingInstant(date, time, tz);
  if (at.getTime() < now.getTime() + BOOKING.leadMinutes * 60_000)
    return `Pick a time at least ${BOOKING.leadMinutes} minutes from now`;
  if (date > addDaysToDate(localDate(now, tz), BOOKING.maxDaysAhead))
    return `You can book up to ${BOOKING.maxDaysAhead} days ahead`;
  const last = new Date(at.getTime() + BOOKING.lastSeatingMinutes * 60_000);
  if (!openState(rules, tz, at).open || !openState(rules, tz, last).open)
    return "We're closed at that time — please pick another slot";
  return null;
}

/** Every bookable "HH:MM" slot on a local date. */
export function bookingSlots(
  rules: BusinessDayRules,
  tz: string,
  date: string,
  now: Date = new Date(),
): string[] {
  const out: string[] = [];
  for (let min = 0; min < 24 * 60; min += BOOKING.slotMinutes) {
    const t = `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
    if (!bookingProblem(rules, tz, date, t, now)) out.push(t);
  }
  return out;
}

/** How long a website booking holds its table. */
export const BOOKING_MINUTES = 90;

/** Statuses whose booking still claims its table. */
export const HOLDING_STATUSES = ['RESERVED', 'CONFIRMED', 'ARRIVED'] as const;

/** Tables already booked for any part of [at, at + minutes). */
export function bookedTableIds(
  bookings: {
    tableId: string | null;
    reservedAt: Date;
    durationMinutes: number;
  }[],
  at: Date,
  minutes = BOOKING_MINUTES,
): Set<string> {
  const start = at.getTime();
  const end = start + minutes * 60_000;
  const ids = new Set<string>();
  for (const b of bookings) {
    if (!b.tableId) continue;
    const bStart = b.reservedAt.getTime();
    const bEnd = bStart + b.durationMinutes * 60_000;
    if (bStart < end && start < bEnd) ids.add(b.tableId);
  }
  return ids;
}

/**
 * Can a party take this table? Too small never; much too big (a couple on
 * an 8-seater) is left for staff to decide.
 */
export function tableFit(
  capacity: number,
  guests: number,
): 'ok' | 'small' | 'large' {
  if (capacity < guests) return 'small';
  if (capacity > guests * 2 && capacity - guests > 2) return 'large';
  return 'ok';
}

/** A booking soon enough that the table's state right now matters. */
export const SOON_MINUTES = 120;
