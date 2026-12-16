import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  CreateReservationDto,
  ReservationStatusDto,
} from '@nodedr-restaurant/types';
import { NotificationsService } from '../../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { WalletService } from '../billing/wallet.service';
import { WebhooksService } from '../webhooks/webhooks.service';

export interface CreateReservationOptions {
  // True only for the public "website" booking path (integrations.service's
  // createReservation, called with an `reservations:write` API key). Staff
  // creating a reservation from the dashboard are never capped — they can
  // always merge tables or make a judgment call the online flow can't.
  fromWebsite?: boolean;
  // The guest picked a table for a future slot on the website: keep it on the
  // booking but don't mark it RESERVED on the live floor view now (someone
  // may be sitting there at the moment). Staff seat them on arrival.
  skipTableHold?: boolean;
}

/** "Thu, 17 Dec, 8:00 pm" in the restaurant's timezone. */
export function bookingWhen(at: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: tz,
  }).format(at);
}

/** The WhatsApp text a guest gets when their booking is confirmed / declined. */
export function bookingMessage(
  kind: 'confirmed' | 'declined',
  r: {
    customerName: string;
    guestCount: number;
    reservedAt: Date;
    table?: { number: string; name: string | null } | null;
  },
  place: { name: string; phone?: string | null; address?: string | null },
  tz: string,
): string {
  const first = r.customerName.trim().split(/\s+/)[0] || 'there';
  const when = bookingWhen(r.reservedAt, tz);
  const guests = `${r.guestCount} ${r.guestCount === 1 ? 'guest' : 'guests'}`;
  const call = place.phone ? `\nCall us: ${place.phone}` : '';
  if (kind === 'declined') {
    return `Hi ${first}, sorry, ${place.name} can't take your table booking for ${when} (${guests}). Please call us to find another time.${call}`;
  }
  const label = r.table ? r.table.name || r.table.number : null;
  // "Table 4", whether the table is named "Table 4" or just numbered 4.
  const table = label
    ? `\n${/table/i.test(label) ? label : `Table ${label}`}`
    : '';
  const where = place.address ? `\n${place.address}` : '';
  return `Hi ${first}, your table at ${place.name} is confirmed.\n${when} · ${guests}${table}${where}${call}\nSee you soon!`;
}

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly webhooks: WebhooksService,
    // Optional so the service can be built by hand in tests.
    @Optional() private readonly wallet?: WalletService,
  ) {}

  list(branchId: string, date?: string) {
    const where: Record<string, unknown> = { branchId };
    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      where.reservedAt = { gte: start, lt: end };
    }
    return this.prisma.reservation.findMany({
      where,
      include: { table: { select: { id: true, number: true, name: true } } },
      orderBy: { reservedAt: 'asc' },
    });
  }

  async create(
    branchId: string,
    dto: CreateReservationDto,
    options: CreateReservationOptions = {},
  ) {
    // A client-supplied tableId from another branch/restaurant must never
    // be trusted directly — without this check, this write would flip a
    // foreign tenant's real table to RESERVED on their own live floor view.
    if (dto.tableId) {
      const table = await this.prisma.table.findFirst({
        where: { id: dto.tableId, floor: { branchId } },
        select: { id: true },
      });
      if (!table) {
        throw new BadRequestException('Table is invalid for this branch');
      }
    }

    if (options.fromWebsite) {
      await this.assertWithinOnlineBookingCapacity(branchId, dto.guestCount);
    }

    // Website bookings are "online"; with auto-confirm on they skip the
    // manual Accept step and go straight to CONFIRMED.
    const autoConfirm = options.fromWebsite
      ? (
          await this.prisma.branch.findUnique({
            where: { id: branchId },
            select: { autoConfirmReservations: true },
          })
        )?.autoConfirmReservations
      : false;

    const created = await this.prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.create({
        data: {
          ...dto,
          branchId,
          ...(options.fromWebsite ? { channel: 'ONLINE' as const } : {}),
          ...(autoConfirm ? { status: 'CONFIRMED' as const } : {}),
        },
      });
      // Holding a table for a reservation marks it RESERVED on the floor
      // view immediately, not just when the guest physically arrives.
      if (reservation.tableId && !options.skipTableHold) {
        await tx.table.update({
          where: { id: reservation.tableId },
          data: { status: 'RESERVED', statusSince: new Date() },
        });
      }
      return reservation;
    });

    this.realtime.emitToBranch(branchId, 'reservation.created', {
      id: created.id,
    });
    if (created.tableId && !options.skipTableHold) {
      this.realtime.emitToBranch(branchId, 'table.updated', {
        id: created.tableId,
      });
    }
    if (created.status === 'CONFIRMED') {
      void this.messageGuest(created.id, 'confirmed');
    }

    // Best-effort, same pattern as OrdersService.checkout()'s "order.new"
    // notify: the reservation has already committed by this point, so a
    // notification failure must never surface as a failed booking. Targeted
    // by permission (reservations.manage), not a hardcoded role, so any
    // custom front-of-house role holding it gets the alert.
    try {
      await this.notifications.notifyByPermission(
        branchId,
        'reservations.manage',
        {
          type: 'reservation.new',
          title: options.fromWebsite
            ? 'New online reservation'
            : 'New reservation',
          body: `${created.customerName} — party of ${created.guestCount}, ${new Date(
            created.reservedAt,
          ).toLocaleString()}`,
          entity: 'Reservation',
          entityId: created.id,
        },
      );
    } catch (err) {
      this.logger.warn(
        `Failed to send reservation.new notification for reservation ${created.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    void this.webhooks.emitForBranch(branchId, 'reservation.created', {
      reservationId: created.id,
      customerName: created.customerName,
      phone: created.phone,
      guestCount: created.guestCount,
      reservedAt: created.reservedAt,
      channel: created.channel,
    });

    return created;
  }

  // Online (website/API) bookings are capped at what roughly 2 tables can
  // seat — a large party still gets in touch with the restaurant directly
  // rather than the site silently accepting a booking no single pair of
  // tables can actually hold. Computed from the branch's own configured
  // table capacities (largest two), not a hardcoded guest count, since
  // table sizes vary per restaurant. If the branch has no tables configured
  // yet, there's nothing to compare against — fail open rather than block
  // every online booking because the floor plan isn't set up.
  private async assertWithinOnlineBookingCapacity(
    branchId: string,
    guestCount: number,
  ) {
    const tables = await this.prisma.table.findMany({
      where: { floor: { branchId } },
      select: { capacity: true },
      orderBy: { capacity: 'desc' },
      take: 2,
    });
    if (tables.length === 0) return;

    const maxOnlineGuests = tables.reduce((sum, t) => sum + t.capacity, 0);
    if (guestCount > maxOnlineGuests) {
      throw new BadRequestException(
        `Online booking is limited to ${maxOnlineGuests} guests (about 2 tables). For a larger party, please call the restaurant directly to reserve.`,
      );
    }
  }

  async updateStatus(
    branchId: string,
    id: string,
    status: ReservationStatusDto,
  ) {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id, branchId },
    });
    if (!reservation) throw new NotFoundException('Reservation not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id },
        data: { status },
      });

      // Arriving a reservation with an assigned table occupies it; completing
      // or cancelling releases it back to available. Mirrors the same
      // table-status side effect checkout() already applies for dine-in
      // orders, kept consistent rather than leaving reservations silently
      // out of sync with the floor view.
      if (result.tableId) {
        if (status === 'ARRIVED') {
          await tx.table.update({
            where: { id: result.tableId },
            data: { status: 'OCCUPIED', statusSince: new Date() },
          });
        } else if (status === 'COMPLETED') {
          await tx.table.update({
            where: { id: result.tableId },
            data: { status: 'AVAILABLE', statusSince: new Date() },
          });
        } else if (status === 'CANCELLED' || status === 'NO_SHOW') {
          // Only free a table this booking was holding — a cancelled
          // future booking must not clear a table someone is sitting at.
          await tx.table.updateMany({
            where: { id: result.tableId, status: 'RESERVED' },
            data: { status: 'AVAILABLE', statusSince: new Date() },
          });
        }
      }

      return result;
    });

    this.realtime.emitToBranch(branchId, 'reservation.updated', {
      id: updated.id,
      status,
    });
    if (updated.tableId) {
      this.realtime.emitToBranch(branchId, 'table.updated', {
        id: updated.tableId,
      });
    }
    if (status === 'CONFIRMED' && reservation.status !== 'CONFIRMED') {
      void this.messageGuest(updated.id, 'confirmed');
    } else if (
      status === 'CANCELLED' &&
      reservation.status === 'RESERVED' &&
      reservation.channel === 'ONLINE'
    ) {
      // Declined before it was ever accepted.
      void this.messageGuest(updated.id, 'declined');
    }
    return updated;
  }

  /**
   * WhatsApp the guest of a website booking when it is confirmed or
   * declined, if the outlet turned it on. Sent from the platform's number
   * and charged from the restaurant's WhatsApp wallet (WalletService takes
   * the charge first and gives it back if the send fails). A confirmation
   * goes out once per booking. Never throws: the booking is already saved.
   */
  async messageGuest(
    reservationId: string,
    kind: 'confirmed' | 'declined',
  ): Promise<boolean> {
    if (!this.wallet) return false;
    try {
      const r = await this.prisma.reservation.findUnique({
        where: { id: reservationId },
        include: {
          table: { select: { number: true, name: true } },
          branch: {
            select: {
              name: true,
              phone: true,
              address: true,
              storefrontBookingWhatsApp: true,
              restaurantId: true,
              restaurant: { select: { name: true, timezone: true } },
            },
          },
        },
      });
      if (
        !r?.phone ||
        r.channel !== 'ONLINE' ||
        !r.branch.storefrontBookingWhatsApp
      ) {
        return false;
      }
      if (kind === 'confirmed') {
        // Claim the send first so a double tap can't message (and charge) twice.
        const { count } = await this.prisma.reservation.updateMany({
          where: { id: r.id, confirmationSentAt: null },
          data: { confirmationSentAt: new Date() },
        });
        if (!count) return false;
      }
      const b = r.branch;
      const placeName =
        b.restaurant.name === b.name || !b.name
          ? b.restaurant.name
          : `${b.restaurant.name} (${b.name})`;
      const sent = await this.wallet.sendCustomerText(
        b.restaurantId,
        r.phone,
        bookingMessage(
          kind,
          r,
          { name: placeName, phone: b.phone, address: b.address },
          b.restaurant.timezone,
        ),
        kind === 'confirmed'
          ? 'Table booking confirmed'
          : 'Table booking declined',
        { kind: 'booking' },
      );
      if (!sent && kind === 'confirmed') {
        // Not sent (no balance / WhatsApp off): let a later confirm retry.
        await this.prisma.reservation.update({
          where: { id: r.id },
          data: { confirmationSentAt: null },
        });
      }
      return sent;
    } catch (err) {
      this.logger.warn(
        `Booking WhatsApp for ${reservationId} skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }
}
