import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  StorefrontBranchDto,
  StorefrontSettingsDto,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { RESERVED_SLUGS, slugify } from './storefront-rules';

/** The owner's side of the storefront: settings, branches, access. */
@Injectable()
export class StorefrontService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
  ) {}

  /** Settings + access + per-branch ordering switches (creates the row on first visit). */
  async get(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: {
        name: true,
        logoUrl: true,
        upiVpa: true,
        storefrontSlug: true,
        storefront: true,
        branches: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            address: true,
            phone: true,
            storefrontListed: true,
            storefrontDelivery: true,
            storefrontTakeaway: true,
            storefrontPayMode: true,
            storefrontPaused: true,
            storefrontBookings: true,
            storefrontBookingNote: true,
            storefrontTablePicker: true,
            storefrontBookingWhatsApp: true,
            _count: { select: { deliveryZones: { where: { isActive: true } } } },
          },
        },
      },
    });
    let slug = restaurant.storefrontSlug;
    if (!slug) slug = await this.assignSlug(restaurantId, restaurant.name);
    const storefront =
      restaurant.storefront ??
      (await this.prisma.storefront.upsert({
        where: { restaurantId },
        create: { restaurantId },
        update: {},
      }));
    const access = await this.billing.storefrontAccess(restaurantId);
    return {
      slug,
      restaurantName: restaurant.name,
      logoUrl: restaurant.logoUrl,
      hasUpi: !!restaurant.upiVpa,
      live: storefront.published && access.allowed,
      storefront,
      access,
      branches: restaurant.branches.map(({ _count, ...b }) => ({
        ...b,
        deliveryZones: _count.deliveryZones,
      })),
    };
  }

  private async assignSlug(restaurantId: string, name: string) {
    let base = slugify(name);
    if (RESERVED_SLUGS.has(base)) base = `${base}-kitchen`;
    for (let i = 0; i < 20; i++) {
      const candidate = i === 0 ? base : `${base.slice(0, 36)}-${i + 1}`;
      try {
        await this.prisma.restaurant.update({
          where: { id: restaurantId },
          data: { storefrontSlug: candidate },
        });
        return candidate;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    throw new ConflictException('Could not pick a link — set one by hand');
  }

  async slugAvailable(restaurantId: string, slug: string) {
    const s = slug.trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(s)) {
      return { available: false, reason: 'Use 3–40 lowercase letters, numbers or dashes' };
    }
    if (RESERVED_SLUGS.has(s)) return { available: false, reason: 'That word is reserved' };
    const taken = await this.prisma.restaurant.findFirst({
      where: { storefrontSlug: s, id: { not: restaurantId } },
      select: { id: true },
    });
    return taken ? { available: false, reason: 'Already taken' } : { available: true };
  }

  async update(restaurantId: string, dto: StorefrontSettingsDto) {
    const { slug, published, ...rest } = dto;
    if (slug !== undefined) {
      const check = await this.slugAvailable(restaurantId, slug);
      if (!check.available) throw new BadRequestException(`Link: ${check.reason}`);
      await this.prisma.restaurant.update({
        where: { id: restaurantId },
        data: { storefrontSlug: slug },
      });
    }
    if (published) {
      const access = await this.billing.storefrontAccess(restaurantId);
      if (!access.allowed) {
        throw new BadRequestException(`Can't publish yet — ${access.reason}`);
      }
    }
    const data = {
      ...rest,
      ...(published !== undefined ? { published } : {}),
      ...(rest.theme ? { theme: rest.theme as Prisma.InputJsonValue } : {}),
      ...(rest.sections ? { sections: rest.sections as Prisma.InputJsonValue } : {}),
    };
    await this.prisma.storefront.upsert({
      where: { restaurantId },
      create: { restaurantId, ...data },
      update: data,
    });
    return this.get(restaurantId);
  }

  async updateBranch(restaurantId: string, branchId: string, dto: StorefrontBranchDto) {
    const { count } = await this.prisma.branch.updateMany({
      where: { id: branchId, restaurantId },
      data: dto,
    });
    if (!count) throw new NotFoundException('Branch not found');
    return this.get(restaurantId);
  }

  /** Storefront orders and sales for the dashboard card. */
  async stats(restaurantId: string, days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [orders, paid, customers] = await Promise.all([
      this.prisma.order.count({
        where: { branch: { restaurantId }, fromStorefront: true, createdAt: { gte: since } },
      }),
      this.prisma.order.aggregate({
        where: {
          branch: { restaurantId },
          fromStorefront: true,
          status: 'PAID',
          createdAt: { gte: since },
        },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['customerId'],
        where: { branch: { restaurantId }, fromStorefront: true, createdAt: { gte: since } },
      }),
    ]);
    return {
      days,
      orders,
      paidOrders: paid._count._all,
      sales: Number(paid._sum.totalAmount ?? 0),
      customers: customers.length,
    };
  }
}
