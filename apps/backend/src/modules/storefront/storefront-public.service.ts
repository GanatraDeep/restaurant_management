import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import type {
  StorefrontBookingDto,
  StorefrontOrderDto,
  StorefrontProfileDto,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { NotificationsService } from '../../notifications/notifications.service';
import { rulesFromBranch } from '../../common/services/branch-time.service';
import { BillingService } from '../billing/billing.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { maxRedeemable } from '../loyalty/loyalty-rules';
import { OrdersService } from '../orders/orders.service';
import { tokenOf } from '../orders/token';
import { GuestVerificationService } from '../public/guest-verification.service';
import { PublicMenuService } from '../public/public-menu.service';
import { MarketingService } from '../marketing/marketing.service';
import { openState, paymentOptions } from './storefront-rules';
import { ReservationsService } from '../reservations/reservations.service';
import {
  BOOKING,
  BOOKING_MINUTES,
  HOLDING_STATUSES,
  SOON_MINUTES,
  bookedTableIds,
  bookingInstant,
  bookingProblem,
  bookingSlots,
  tableFit,
} from './booking-rules';

/** A storefront customer's sign-in, good for every branch of the restaurant. */
export interface ShopperClaims {
  typ: 'shopper';
  restaurantId: string;
  phone: string;
  name: string;
  /** False when the server can't send WhatsApp codes (no OTP was checked). */
  verified: boolean;
}

const SHOPPER_TTL = '180d';
type Address = { label?: string; address: string; pincode: string };

/**
 * The public storefront at /s/<slug>: restaurant info, outlets and their
 * menus, delivery-zone checks, WhatsApp-OTP sign-in that stays signed in,
 * saved addresses, loyalty, placing and tracking orders.
 */
@Injectable()
export class StorefrontPublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly orders: OrdersService,
    private readonly guests: GuestVerificationService,
    private readonly menu: PublicMenuService,
    private readonly loyalty: LoyaltyService,
    private readonly billing: BillingService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly marketing: MarketingService,
    private readonly reservations: ReservationsService,
  ) {}

  // -------------------------------------------------------------------------
  // Store
  // -------------------------------------------------------------------------

  private async store(slug: string, opts: { preview?: boolean } = {}) {
    const r = await this.prisma.restaurant.findUnique({
      where: { storefrontSlug: slug.toLowerCase() },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        upiVpa: true,
        upiPayeeName: true,
        timezone: true,
        storefront: true,
      },
    });
    if (!r || !r.storefront)
      throw new NotFoundException('This store does not exist');
    if (!opts.preview) {
      const access = await this.billing.storefrontAccess(r.id);
      if (!r.storefront.published || !access.allowed) {
        throw new NotFoundException('This store is not open online yet');
      }
    }
    return r;
  }

  private async branchOf(restaurantId: string, branchId: string) {
    const b = await this.prisma.branch.findFirst({
      where: {
        id: branchId,
        restaurantId,
        isActive: true,
        storefrontListed: true,
      },
    });
    if (!b)
      throw new NotFoundException('This outlet is not taking online orders');
    return b;
  }

  /** Everything the storefront home page needs. */
  async info(slug: string, preview = false) {
    const r = await this.store(slug, { preview });
    const branches = await this.prisma.branch.findMany({
      where: { restaurantId: r.id, isActive: true, storefrontListed: true },
      orderBy: { createdAt: 'asc' },
      include: {
        deliveryZones: {
          where: { isActive: true },
          select: {
            name: true,
            fee: true,
            minOrderAmount: true,
            etaMinutes: true,
          },
        },
        loyaltyProgram: true,
      },
    });
    const maxGuests = await this.bookingMaxGuests(
      branches.filter((b) => b.storefrontBookings).map((b) => b.id),
    );
    const sf = r.storefront!;
    const featuredIds = sf.featuredItemIds ?? [];
    const featured = featuredIds.length
      ? await this.prisma.menuItem.findMany({
          where: { id: { in: featuredIds }, isActive: true },
          select: {
            id: true,
            name: true,
            imageUrl: true,
            price: true,
            branchId: true,
            isVeg: true,
            description: true,
          },
        })
      : [];
    const now = new Date();
    const offers = await this.prisma.coupon.findMany({
      where: {
        branchId: { in: branches.map((b) => b.id) },
        isActive: true,
        AND: [
          { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
          { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
        ],
      },
      take: 6,
      orderBy: { createdAt: 'desc' },
    });
    const ruleOffers = await this.marketing.storeOffers(
      branches.map((b) => b.id),
      now,
    );
    return {
      restaurant: { id: r.id, name: r.name, logoUrl: r.logoUrl },
      storefront: {
        template: sf.template,
        theme: sf.theme,
        tagline: sf.tagline,
        about: sf.about,
        bannerUrl: sf.bannerUrl,
        bannerTitle: sf.bannerTitle,
        bannerSubtitle: sf.bannerSubtitle,
        announcement: sf.announcement,
        sections: sf.sections,
        instagram: sf.instagram,
        facebook: sf.facebook,
        whatsapp: sf.whatsapp,
        contactPhone: sf.contactPhone,
        contactEmail: sf.contactEmail,
        seoTitle: sf.seoTitle,
        seoDescription: sf.seoDescription,
        published: sf.published,
      },
      featured: featuredIds
        .map((id) => featured.find((f) => f.id === id))
        .filter(Boolean)
        .map((f) => ({ ...f!, price: Number(f!.price) })),
      offers: [
        ...offers
          .filter((o) => o.usageLimit == null || o.usedCount < o.usageLimit)
          .map((o) => ({
            code: o.code,
            kind: o.kind,
            value: Number(o.value),
            minOrderAmount: Number(o.minOrderAmount),
            maxDiscount: o.maxDiscount != null ? Number(o.maxDiscount) : null,
            branchId: o.branchId,
          })),
        ...ruleOffers,
      ],
      otpEnabled: this.guests.canSendCodes(),
      branches: branches.map((b) => {
        const state = openState(
          rulesFromBranch(b),
          r.timezone || 'Asia/Kolkata',
        );
        const pay = paymentOptions(b.storefrontPayMode, !!r.upiVpa);
        const lp = b.loyaltyProgram;
        return {
          id: b.id,
          name: b.name,
          address: b.address,
          phone: b.phone,
          delivery: b.storefrontDelivery,
          takeaway: b.storefrontTakeaway,
          paused: b.storefrontPaused,
          bookings: b.storefrontBookings,
          bookingNote: b.storefrontBookingNote,
          bookingMaxGuests: maxGuests.get(b.id) ?? null,
          tablePicker: b.storefrontBookings && b.storefrontTablePicker,
          open: state.open,
          hoursKnown: state.known,
          todayHours: state.today,
          weeklyHours: b.weeklyHours,
          payNow: pay.payNow,
          cod: pay.cod,
          zones: b.deliveryZones.map((z) => ({
            name: z.name,
            fee: Number(z.fee),
            minOrderAmount: Number(z.minOrderAmount),
            etaMinutes: z.etaMinutes,
          })),
          loyalty:
            lp && lp.enabled
              ? {
                  name: lp.name,
                  mode: lp.mode,
                  earnPerCurrency: lp.earnPerCurrency,
                  pointValue: Number(lp.pointValue),
                  cashbackPercent: Number(lp.cashbackPercent),
                  signupBonus: lp.signupBonus,
                  firstOnlineBonus: lp.firstOnlineBonus,
                  referrerBonus: lp.referrerBonus,
                  refereeBonus: lp.refereeBonus,
                }
              : null,
        };
      }),
    };
  }

  // -------------------------------------------------------------------------
  // Table bookings
  // -------------------------------------------------------------------------

  /**
   * The largest party a guest can book online per outlet: the two biggest
   * tables, the same cap ReservationsService applies to website bookings.
   * Null = no tables set up, no cap.
   */
  private async bookingMaxGuests(branchIds: string[]) {
    const out = new Map<string, number>();
    if (!branchIds.length) return out;
    const tables = await this.prisma.table.findMany({
      where: { floor: { branchId: { in: branchIds } } },
      select: { capacity: true, floor: { select: { branchId: true } } },
    });
    for (const id of branchIds) {
      const caps = tables
        .filter((t) => t.floor.branchId === id)
        .map((t) => t.capacity)
        .sort((a, b) => b - a);
      if (caps.length) out.set(id, (caps[0] ?? 0) + (caps[1] ?? 0));
    }
    return out;
  }

  private async bookingBranch(slug: string, branchId: string, preview = false) {
    const r = await this.store(slug, { preview });
    const b = await this.branchOf(r.id, branchId);
    if (!b.storefrontBookings)
      throw new BadRequestException(
        'This outlet is not taking table bookings online. Please call them to book.',
      );
    return { r, b, tz: r.timezone || 'Asia/Kolkata' };
  }

  /** Bookable times on a date, in the outlet's local time. */
  async bookingSlots(
    slug: string,
    branchId: string,
    date: string,
    preview = false,
  ) {
    const { b, tz } = await this.bookingBranch(slug, branchId, preview);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      throw new BadRequestException('Pick a date');
    return {
      date,
      slots: bookingSlots(rulesFromBranch(b), tz, date),
      maxDaysAhead: BOOKING.maxDaysAhead,
    };
  }

  /**
   * Tables already taken for a 90-minute booking at `at`: other bookings on
   * them, and — for a slot within the next two hours — tables that are busy
   * on the floor right now.
   */
  private async takenTables(branchId: string, at: Date) {
    const bookings = await this.prisma.reservation.findMany({
      where: {
        branchId,
        tableId: { not: null },
        status: { in: [...HOLDING_STATUSES] },
        reservedAt: {
          gte: new Date(at.getTime() - 12 * 3600_000),
          lt: new Date(at.getTime() + BOOKING_MINUTES * 60_000),
        },
      },
      select: { tableId: true, reservedAt: true, durationMinutes: true },
    });
    const taken = bookedTableIds(bookings, at);
    if (at.getTime() - Date.now() < SOON_MINUTES * 60_000) {
      const busy = await this.prisma.table.findMany({
        where: { floor: { branchId }, status: { not: 'AVAILABLE' } },
        select: { id: true },
      });
      for (const t of busy) taken.add(t.id);
    }
    return taken;
  }

  /**
   * The outlet's floor plan for a slot, so a guest can pick a table. Shows
   * only layout, size and free / taken — never who booked what.
   */
  async floorPlan(
    slug: string,
    branchId: string,
    q: { date: string; time: string; guests: number },
    preview = false,
  ) {
    const { b, tz } = await this.bookingBranch(slug, branchId, preview);
    if (!b.storefrontTablePicker)
      throw new BadRequestException('Tables are given out by the restaurant');
    const guests = Math.max(1, Math.min(50, Math.round(q.guests) || 1));
    const problem = bookingProblem(rulesFromBranch(b), tz, q.date, q.time);
    if (problem) throw new BadRequestException(problem);
    const at = bookingInstant(q.date, q.time, tz);
    const [floors, taken] = await Promise.all([
      this.prisma.floor.findMany({
        where: { branchId: b.id },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          name: true,
          tables: {
            orderBy: { number: 'asc' },
            select: {
              id: true,
              number: true,
              name: true,
              capacity: true,
              posX: true,
              posY: true,
              width: true,
              height: true,
              rotation: true,
              shape: true,
            },
          },
        },
      }),
      this.takenTables(b.id, at),
    ]);
    const pad = 12;
    return {
      floors: floors
        .filter((f) => f.tables.length)
        .map((f) => {
          // Crop to the tables so a phone shows the plan, not empty canvas.
          const minX = Math.min(...f.tables.map((t) => t.posX));
          const minY = Math.min(...f.tables.map((t) => t.posY));
          const maxX = Math.max(...f.tables.map((t) => t.posX + t.width));
          const maxY = Math.max(...f.tables.map((t) => t.posY + t.height));
          return {
            id: f.id,
            name: f.name,
            width: maxX - minX + pad * 2,
            height: maxY - minY + pad * 2,
            tables: f.tables.map((t) => {
              const fit = tableFit(t.capacity, guests);
              return {
                id: t.id,
                label: t.name || t.number,
                capacity: t.capacity,
                x: t.posX - minX + pad,
                y: t.posY - minY + pad,
                w: t.width,
                h: t.height,
                rotation: t.rotation,
                shape: t.shape,
                state: taken.has(t.id) ? ('taken' as const) : fit,
              };
            }),
          };
        }),
    };
  }

  /**
   * A table request from the website. Goes through the same path as other
   * website bookings: online channel, party-size cap, auto-confirm when the
   * outlet has it on, and an alert to staff who manage reservations.
   */
  async book(slug: string, branchId: string, dto: StorefrontBookingDto) {
    const { b, tz } = await this.bookingBranch(slug, branchId);
    const problem = bookingProblem(rulesFromBranch(b), tz, dto.date, dto.time);
    if (problem) throw new BadRequestException(problem);
    const reservedAt = bookingInstant(dto.date, dto.time, tz);

    let tableId: string | undefined;
    if (dto.tableId) {
      if (!b.storefrontTablePicker)
        throw new BadRequestException('Tables are given out by the restaurant');
      const table = await this.prisma.table.findFirst({
        where: { id: dto.tableId, floor: { branchId: b.id } },
        select: { id: true, capacity: true },
      });
      if (!table) throw new BadRequestException('Pick a table from the plan');
      if (tableFit(table.capacity, dto.guests) !== 'ok')
        throw new BadRequestException(
          `That table doesn’t suit ${dto.guests} guests — pick another`,
        );
      tableId = table.id;
    }
    const specialRequests =
      [dto.occasion && `Occasion: ${dto.occasion}`, dto.note]
        .filter(Boolean)
        .join(' · ') || undefined;

    // A double tap or a retry returns the booking already made.
    const existing = await this.prisma.reservation.findFirst({
      where: {
        branchId: b.id,
        phone: dto.phone,
        reservedAt,
        guestCount: dto.guests,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      },
    });
    if (existing) return this.bookingResult(existing, b);
    if (tableId && (await this.takenTables(b.id, reservedAt)).has(tableId))
      throw new BadRequestException(
        'Someone just booked that table — please pick another',
      );
    const reservation = await this.reservations.create(
      b.id,
      {
        customerName: dto.name,
        phone: dto.phone,
        guestCount: dto.guests,
        reservedAt,
        durationMinutes: BOOKING_MINUTES,
        tableId,
        specialRequests,
      },
      { fromWebsite: true, skipTableHold: true },
    );
    return this.bookingResult(reservation, b);
  }

  private async bookingResult(
    reservation: {
      id: string;
      status: string;
      reservedAt: Date;
      guestCount: number;
      tableId: string | null;
    },
    b: { name: string; phone: string | null; address: string | null },
  ) {
    const table = reservation.tableId
      ? await this.prisma.table.findUnique({
          where: { id: reservation.tableId },
          select: { number: true, name: true },
        })
      : null;
    return {
      id: reservation.id,
      status: reservation.status,
      reservedAt: reservation.reservedAt,
      guests: reservation.guestCount,
      table: table ? table.name || table.number : null,
      outlet: { name: b.name, phone: b.phone, address: b.address },
    };
  }

  async branchMenu(slug: string, branchId: string, preview = false) {
    const r = await this.store(slug, { preview });
    await this.branchOf(r.id, branchId);
    return { categories: await this.menu.menuCategoriesForBranch(branchId) };
  }

  /** Does this branch deliver to a pincode, and on what terms? */
  async deliveryCheck(slug: string, branchId: string, pincode: string) {
    const r = await this.store(slug);
    const b = await this.branchOf(r.id, branchId);
    if (!b.storefrontDelivery)
      return { delivers: false, reason: 'This outlet only does takeaway' };
    const zones = await this.prisma.deliveryZone.findMany({
      where: { branchId, isActive: true },
    });
    if (!zones.length)
      return {
        delivers: true,
        fee: 0,
        minOrderAmount: 0,
        etaMinutes: null,
        zone: null,
      };
    const zone = zones.find((z) => z.pincodes.includes(pincode));
    if (!zone)
      return {
        delivers: false,
        reason: 'Sorry, we don’t deliver to this pincode yet',
      };
    return {
      delivers: true,
      zone: zone.name,
      fee: Number(zone.fee),
      minOrderAmount: Number(zone.minOrderAmount),
      etaMinutes: zone.etaMinutes,
    };
  }

  // -------------------------------------------------------------------------
  // Sign-in (WhatsApp OTP, stays signed in for 180 days)
  // -------------------------------------------------------------------------

  /** The branch whose OTP table holds codes for this restaurant's storefront. */
  private async otpBranch(restaurantId: string) {
    const b = await this.prisma.branch.findFirst({
      where: { restaurantId, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!b) throw new NotFoundException('This store has no outlets');
    return b.id;
  }

  async loginStart(slug: string, name: string, phone: string) {
    const r = await this.store(slug);
    if (!this.guests.canSendCodes()) {
      // No WhatsApp on this server: signed in without a code, but such a
      // session can't spend points or see saved addresses.
      return {
        verified: true as const,
        token: await this.sign(r.id, name, phone, false),
      };
    }
    const branchId = await this.otpBranch(r.id);
    const sent = await this.guests.sendCode(
      branchId,
      phone,
      name,
      `To sign in to ${r.name}`,
    );
    return { verified: false as const, ...sent };
  }

  async loginCheck(slug: string, phone: string, code: string) {
    const r = await this.store(slug);
    const branchId = await this.otpBranch(r.id);
    const name = await this.guests.checkCode(branchId, phone, code);
    // Remember the number as verified on every branch it already exists in.
    await this.prisma.customer.updateMany({
      where: { branch: { restaurantId: r.id }, phone },
      data: { phoneVerifiedAt: new Date() },
    });
    return { token: await this.sign(r.id, name, phone, true) };
  }

  private sign(
    restaurantId: string,
    name: string,
    phone: string,
    verified: boolean,
  ) {
    const claims: ShopperClaims = {
      typ: 'shopper',
      restaurantId,
      phone,
      name,
      verified,
    };
    return this.jwt.signAsync(claims, { expiresIn: SHOPPER_TTL });
  }

  private async shopper(slug: string, token: string | undefined) {
    const r = await this.store(slug);
    if (!token)
      throw new UnauthorizedException('Please sign in with your mobile number');
    let claims: ShopperClaims;
    try {
      claims = await this.jwt.verifyAsync<ShopperClaims>(token);
    } catch {
      throw new UnauthorizedException('Please sign in again');
    }
    if (claims.typ !== 'shopper' || claims.restaurantId !== r.id) {
      throw new UnauthorizedException('Please sign in again');
    }
    return { r, claims };
  }

  /** The shopper's customer record at a branch (made on first use). */
  private customerAt(
    branchId: string,
    claims: ShopperClaims,
    referralCode?: string,
  ) {
    return this.guests.findOrCreateCustomer(
      branchId,
      claims.name,
      claims.phone,
      {
        verified: claims.verified,
        referralCode,
      },
    );
  }

  /** Profile, saved addresses and loyalty at the chosen branch. */
  async me(slug: string, token: string | undefined, branchId?: string) {
    const { r, claims } = await this.shopper(slug, token);
    const records = await this.prisma.customer.findMany({
      where: { branch: { restaurantId: r.id }, phone: claims.phone },
      orderBy: { createdAt: 'asc' },
    });
    const first = records[0];
    const addresses = this.mergeAddresses(records.map((c) => c.addresses));
    let loyalty: Awaited<ReturnType<LoyaltyService['member']>> | null = null;
    if (branchId) {
      await this.branchOf(r.id, branchId);
      const c =
        records.find((x) => x.branchId === branchId) ??
        (await this.customerAt(branchId, claims));
      loyalty = await this.loyalty.member(branchId, c.id);
    }
    return {
      name: first?.name ?? claims.name,
      phone: claims.phone,
      email: first?.email ?? null,
      birthday: first?.birthday ?? null,
      anniversary: first?.anniversary ?? null,
      verified: claims.verified,
      addresses: claims.verified ? addresses : [],
      loyalty,
    };
  }

  private mergeAddresses(lists: unknown[]): Address[] {
    const out: Address[] = [];
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const a of list as Address[]) {
        if (
          !a?.address ||
          out.some((x) => x.address === a.address && x.pincode === a.pincode)
        )
          continue;
        out.push({ label: a.label, address: a.address, pincode: a.pincode });
      }
    }
    return out.slice(0, 10);
  }

  async updateProfile(
    slug: string,
    token: string | undefined,
    branchId: string,
    dto: StorefrontProfileDto,
  ) {
    const { r, claims } = await this.shopper(slug, token);
    await this.branchOf(r.id, branchId);
    const c = await this.customerAt(branchId, claims, dto.referralCode);
    const { referralCode, ...profile } = dto;
    if (referralCode) {
      const ok = await this.loyalty.applyReferral(c.id, referralCode);
      // A brand-new customer already got it linked when the record was made.
      const linked = await this.prisma.customer.findUnique({
        where: { id: c.id },
        select: { referredById: true },
      });
      if (!ok && !linked?.referredById) {
        throw new BadRequestException(
          'That referral code didn’t work — it must be a friend’s code, used before your first order',
        );
      }
    }
    if (Object.keys(profile).length) {
      await this.prisma.customer.updateMany({
        where: { branch: { restaurantId: r.id }, phone: claims.phone },
        data: profile,
      });
    }
    return this.me(slug, token, branchId);
  }

  async deleteAddress(slug: string, token: string | undefined, index: number) {
    const { r, claims } = await this.shopper(slug, token);
    const records = await this.prisma.customer.findMany({
      where: { branch: { restaurantId: r.id }, phone: claims.phone },
      select: { id: true, addresses: true },
    });
    const all = this.mergeAddresses(records.map((c) => c.addresses));
    const gone = all[index];
    if (!gone) return this.me(slug, token);
    for (const c of records) {
      const list = (
        Array.isArray(c.addresses) ? (c.addresses as Address[]) : []
      ).filter(
        (a) => !(a.address === gone.address && a.pincode === gone.pincode),
      );
      await this.prisma.customer.update({
        where: { id: c.id },
        data: { addresses: list },
      });
    }
    return this.me(slug, token);
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  async placeOrder(
    slug: string,
    token: string | undefined,
    dto: StorefrontOrderDto,
  ) {
    const { r, claims } = await this.shopper(slug, token);
    const branch = await this.branchOf(r.id, dto.branchId);
    if (branch.storefrontPaused) {
      throw new BadRequestException(
        'This outlet has paused online orders for now — please try again later',
      );
    }
    if (dto.type === 'DELIVERY' && !branch.storefrontDelivery) {
      throw new BadRequestException(
        'This outlet does not deliver — choose takeaway',
      );
    }
    if (dto.type === 'TAKEAWAY' && !branch.storefrontTakeaway) {
      throw new BadRequestException('This outlet only delivers');
    }
    if (dto.type === 'DELIVERY' && !dto.delivery) {
      throw new BadRequestException('Add your delivery address');
    }
    const state = openState(
      rulesFromBranch(branch),
      r.timezone || 'Asia/Kolkata',
    );
    if (!state.open && !dto.scheduledFor) {
      throw new BadRequestException(
        'We are closed right now — schedule your order for later',
      );
    }
    const pay = paymentOptions(branch.storefrontPayMode, !!r.upiVpa);
    if (dto.payment === 'PAY_NOW' && !pay.payNow) {
      throw new BadRequestException(
        'Online payment is not available — choose cash on delivery / pickup',
      );
    }
    if (dto.payment === 'COD' && !pay.cod) {
      throw new BadRequestException(
        'This outlet takes payment up front — choose Pay now',
      );
    }
    if ((dto.loyaltyPoints || dto.loyaltyRewardId) && !claims.verified) {
      throw new ForbiddenException('Verify your number to use your points');
    }
    if (dto.items.some((i) => i.portion === 'CUSTOM')) {
      throw new BadRequestException('One of the items is not available online');
    }

    const customer = await this.customerAt(branch.id, claims);
    const staff = await this.menu.receivingStaff(branch.id, null);
    const payFirst = dto.payment === 'PAY_NOW';
    let order: { id: string };
    try {
      order = await this.orders.createOrder(
        branch.id,
        staff,
        {
          type: dto.type,
          customerId: customer.id,
          guestName: customer.name ?? claims.name,
          notes: [
            dto.payment === 'COD'
              ? dto.type === 'DELIVERY'
                ? 'Cash on delivery'
                : 'Pay at pickup'
              : 'Paid online (UPI)',
            dto.notes,
          ]
            .filter(Boolean)
            .join(' · '),
          scheduledFor: dto.scheduledFor,
          delivery:
            dto.type === 'DELIVERY' && dto.delivery
              ? {
                  address: dto.delivery.address,
                  pincode: dto.delivery.pincode,
                  phone: claims.phone,
                }
              : undefined,
          items: dto.items.map((i) => ({
            ...i,
            modifierIds: i.modifierIds ?? [],
          })),
        } as never,
        {
          channel: 'ONLINE',
          requireAcceptance: true,
          payFirst,
          clientRequestId: dto.clientRequestId,
          storefront: {
            loyaltyPointsRequested: dto.loyaltyRewardId
              ? 0
              : (dto.loyaltyPoints ?? 0),
            loyaltyRewardId: dto.loyaltyRewardId ?? null,
            couponCode: dto.couponCode ?? null,
          },
        },
      );
    } catch (e) {
      // Same basket sent twice (dropped connection): return the first order.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002' &&
        dto.clientRequestId
      ) {
        const existing = await this.prisma.order.findFirst({
          where: { branchId: branch.id, clientRequestId: dto.clientRequestId },
          select: { id: true },
        });
        if (existing) return this.orderStatus(slug, token, existing.id);
      }
      throw e;
    }

    // Check the points / coupon now, so a bad choice is reported while the
    // customer is still on the page (and dropped from the order).
    try {
      await this.orders.previewBill(
        branch.id,
        order.id,
        this.adjOf({
          loyaltyPointsRequested: dto.loyaltyRewardId
            ? 0
            : (dto.loyaltyPoints ?? 0),
          loyaltyRewardId: dto.loyaltyRewardId ?? null,
          couponCode: dto.couponCode ?? null,
        }),
      );
    } catch (e) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          loyaltyPointsRequested: 0,
          loyaltyRewardId: null,
          couponCode: null,
        },
      });
      void e;
    }

    if (
      dto.type === 'DELIVERY' &&
      dto.delivery?.save !== false &&
      dto.delivery
    ) {
      const list = Array.isArray(customer.addresses)
        ? (customer.addresses as Address[])
        : [];
      if (
        !list.some(
          (a) =>
            a.address === dto.delivery!.address &&
            a.pincode === dto.delivery!.pincode,
        )
      ) {
        await this.prisma.customer.update({
          where: { id: customer.id },
          data: {
            addresses: [
              {
                label: dto.delivery.label || 'Home',
                address: dto.delivery.address,
                pincode: dto.delivery.pincode,
              },
              ...list,
            ].slice(0, 10),
            ...(customer.address ? {} : { address: dto.delivery.address }),
          },
        });
      }
    }
    return this.orderStatus(slug, token, order.id);
  }

  private adjOf(o: {
    loyaltyPointsRequested: number;
    loyaltyRewardId: string | null;
    couponCode: string | null;
  }) {
    return {
      ...(o.loyaltyRewardId
        ? { loyaltyRewardId: o.loyaltyRewardId }
        : o.loyaltyPointsRequested
          ? { loyaltyPointsToRedeem: o.loyaltyPointsRequested }
          : {}),
      ...(o.couponCode ? { couponCode: o.couponCode } : {}),
    };
  }

  private async ownOrder(restaurantId: string, phone: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        fromStorefront: true,
        branch: { restaurantId },
        customer: { phone },
      },
      include: {
        items: {
          select: {
            id: true,
            nameSnapshot: true,
            quantity: true,
            lineTotal: true,
            status: true,
          },
        },
        branch: {
          select: { id: true, name: true, phone: true, tokenEnabled: true },
        },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async orderStatus(slug: string, token: string | undefined, orderId: string) {
    const { r, claims } = await this.shopper(slug, token);
    const order = await this.ownOrder(r.id, claims.phone, orderId);
    let bill: Awaited<ReturnType<OrdersService['previewBill']>> | null = null;
    try {
      bill = await this.orders.previewBill(
        order.branchId,
        order.id,
        order.status === 'OPEN'
          ? this.adjOf({
              loyaltyPointsRequested: order.loyaltyPointsRequested,
              loyaltyRewardId: order.loyaltyRewardId,
              couponCode: order.couponCode,
            })
          : {},
      );
    } catch {
      bill = await this.orders
        .previewBill(order.branchId, order.id, {})
        .catch(() => null);
    }
    const payNow = order.payFirst && order.status === 'OPEN';
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      token: order.branch.tokenEnabled ? tokenOf(order.orderNumber) : null,
      type: order.type,
      status: order.status,
      acceptance: order.acceptance,
      deliveryStatus: order.deliveryStatus,
      deliveryEtaAt: order.deliveryEtaAt,
      deliveryAddress: order.deliveryAddress,
      scheduledFor: order.scheduledFor,
      createdAt: order.createdAt,
      payFirst: order.payFirst,
      guestPaidAt: order.guestPaidAt,
      branch: {
        id: order.branch.id,
        name: order.branch.name,
        phone: order.branch.phone,
      },
      items: order.items.map((i) => ({ ...i, lineTotal: Number(i.lineTotal) })),
      bill: bill
        ? {
            subtotal: bill.subtotal,
            discountAmount: bill.discountAmount,
            couponCode: bill.couponCode,
            promotionName: bill.promotionName,
            loyaltyPointsRedeemed: bill.loyaltyPointsRedeemed,
            loyaltyDiscountAmount: bill.loyaltyDiscountAmount,
            taxAmount: bill.taxAmount,
            deliveryFee: bill.deliveryFee,
            takeawayCharge: bill.takeawayCharge,
            totalDue: bill.totalDue,
            balanceDue: bill.balanceDue,
          }
        : null,
      pointsEarned: order.loyaltyPointsEarned,
      upi:
        payNow && r.upiVpa
          ? { vpa: r.upiVpa, payeeName: r.upiPayeeName ?? r.name }
          : null,
    };
  }

  async myOrders(slug: string, token: string | undefined) {
    const { r, claims } = await this.shopper(slug, token);
    const rows = await this.prisma.order.findMany({
      where: {
        fromStorefront: true,
        branch: { restaurantId: r.id },
        customer: { phone: claims.phone },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        orderNumber: true,
        type: true,
        status: true,
        acceptance: true,
        totalAmount: true,
        createdAt: true,
        branch: { select: { name: true } },
        items: {
          select: { nameSnapshot: true, quantity: true, menuItemId: true },
        },
      },
    });
    return rows.map((o) => ({ ...o, totalAmount: Number(o.totalAmount) }));
  }

  /** Pay-now: the customer says they've paid by UPI (staff check before accepting). */
  async markPaid(
    slug: string,
    token: string | undefined,
    orderId: string,
    reference?: string,
  ) {
    const { r, claims } = await this.shopper(slug, token);
    const order = await this.ownOrder(r.id, claims.phone, orderId);
    if (
      !order.payFirst ||
      order.status !== 'OPEN' ||
      order.acceptance !== 'PENDING'
    ) {
      throw new BadRequestException('This order is not waiting for payment');
    }
    await this.prisma.order.update({
      where: { id: order.id },
      data: { guestPaidAt: new Date(), guestPayRef: reference || null },
    });
    this.realtime.emitToBranch(order.branchId, 'order.updated', {
      id: order.id,
    });
    try {
      await this.notifications.notifyByPermission(
        order.branchId,
        'orders.accept',
        {
          type: 'order.pending',
          title: `Online order ${order.orderNumber}: ${claims.name} says they've paid`,
          body: `₹${Number(order.totalAmount)}${reference ? ` · UPI ref ${reference}` : ''} — check your UPI app, then accept`,
          entity: 'Order',
          entityId: order.id,
        },
      );
    } catch {
      // Best-effort.
    }
    return this.orderStatus(slug, token, orderId);
  }

  /** Most points usable on a basket (for the checkout slider). */
  async redeemQuote(
    slug: string,
    token: string | undefined,
    branchId: string,
    amount: number,
  ) {
    const { r, claims } = await this.shopper(slug, token);
    await this.branchOf(r.id, branchId);
    if (!claims.verified) return { maxPoints: 0, pointValue: 0, balance: 0 };
    const c = await this.customerAt(branchId, claims);
    const program = await this.loyalty.program(branchId);
    return {
      balance: c.loyaltyPoints,
      pointValue: program.pointValue,
      maxPoints: maxRedeemable(program, {
        balance: c.loyaltyPoints,
        billAmount: amount,
      }),
    };
  }
}
