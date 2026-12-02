import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  businessDate,
  businessRange,
  localDate,
  type BusinessDayRules,
  type DayHoursRule,
} from '../time';

/** A branch's report day: its timezone plus its business-day (shift) rules. */
export class BranchDay {
  constructor(
    readonly tz: string,
    readonly rules: BusinessDayRules,
  ) {}

  /** Half-open range covering business days from..to inclusive. */
  range(from: string, to: string) {
    return businessRange(from, to, this.tz, this.rules);
  }

  /** The business day an instant belongs to. */
  dateOf(instant: Date) {
    return businessDate(instant, this.tz, this.rules);
  }

  /** Today's business day (at 01:00 after a late night, still yesterday's). */
  today() {
    return this.dateOf(new Date());
  }

  /** Calendar date in the restaurant's timezone (no business-day shift). */
  calendarDate(instant: Date) {
    return localDate(instant, this.tz);
  }
}

/** Parses the stored branch columns into business-day rules. */
export function rulesFromBranch(b: {
  dayEndTime?: string | null;
  weeklyHours?: unknown;
  hoursOverrides?: unknown;
}): BusinessDayRules {
  const weekly = Array.isArray(b.weeklyHours)
    ? (b.weeklyHours as (DayHoursRule | null)[])
    : null;
  const overrides: Record<string, DayHoursRule> = {};
  if (Array.isArray(b.hoursOverrides)) {
    for (const o of b.hoursOverrides as (DayHoursRule & { date?: string })[]) {
      if (o?.date) overrides[o.date] = o;
    }
  }
  return {
    dayEndTime: b.dayEndTime || '00:00',
    weeklyHours: weekly,
    overrides,
  };
}

/** Looks up the restaurant timezone a branch's reports should be cut in. */
@Injectable()
export class BranchTimeService {
  constructor(private readonly prisma: PrismaService) {}

  async tzForBranch(branchId: string): Promise<string> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { restaurant: { select: { timezone: true } } },
    });
    return branch?.restaurant.timezone ?? 'Asia/Kolkata';
  }

  async tzForRestaurant(restaurantId: string): Promise<string> {
    const r = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { timezone: true },
    });
    return r?.timezone ?? 'Asia/Kolkata';
  }

  /** Timezone + shift timings: what a branch's report day means. */
  async dayForBranch(branchId: string): Promise<BranchDay> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        dayEndTime: true,
        weeklyHours: true,
        hoursOverrides: true,
        restaurant: { select: { timezone: true } },
      },
    });
    return new BranchDay(
      branch?.restaurant.timezone ?? 'Asia/Kolkata',
      rulesFromBranch(branch ?? {}),
    );
  }
}
