import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  publicVerifyCheckSchema,
  storefrontBookingSchema,
  type StorefrontBookingDto,
  publicVerifyStartSchema,
  storefrontOrderSchema,
  storefrontProfileSchema,
  type PublicVerifyCheckDto,
  type PublicVerifyStartDto,
  type StorefrontOrderDto,
  type StorefrontProfileDto,
} from '@nodedr-restaurant/types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { StorefrontPublicService } from './storefront-public.service';

const bearer = (h?: string) =>
  h && h.startsWith('Bearer ') ? h.slice(7).trim() : undefined;

// Deliberately unauthenticated: the restaurant's public website. Customers
// sign in with a WhatsApp code and then carry a shopper token (Bearer).
@ApiTags('public')
@Controller('v1/public/store/:slug')
export class StorefrontPublicController {
  constructor(private readonly store: StorefrontPublicService) {}

  @Get()
  info(@Param('slug') slug: string) {
    return this.store.info(slug);
  }

  @Get('branches/:branchId/menu')
  menu(@Param('slug') slug: string, @Param('branchId') branchId: string) {
    return this.store.branchMenu(slug, branchId);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('branches/:branchId/delivery-check')
  deliveryCheck(
    @Param('slug') slug: string,
    @Param('branchId') branchId: string,
    @Query('pincode') pincode: string,
  ) {
    return this.store.deliveryCheck(slug, branchId, String(pincode ?? '').trim());
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('branches/:branchId/booking-slots')
  bookingSlots(
    @Param('slug') slug: string,
    @Param('branchId') branchId: string,
    @Query('date') date: string,
  ) {
    return this.store.bookingSlots(slug, branchId, String(date ?? ''));
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('branches/:branchId/floor-plan')
  floorPlan(
    @Param('slug') slug: string,
    @Param('branchId') branchId: string,
    @Query('date') date: string,
    @Query('time') time: string,
    @Query('guests') guests: string,
  ) {
    return this.store.floorPlan(slug, branchId, {
      date: String(date ?? ''),
      time: String(time ?? ''),
      guests: Number(guests),
    });
  }

  // Anyone can request a table: keep it tight per visitor.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('branches/:branchId/bookings')
  book(
    @Param('slug') slug: string,
    @Param('branchId') branchId: string,
    @Body(new ZodValidationPipe(storefrontBookingSchema))
    dto: StorefrontBookingDto,
  ) {
    return this.store.book(slug, branchId, dto);
  }

  // Sends a WhatsApp code: tight limits.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login/start')
  loginStart(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(publicVerifyStartSchema)) body: PublicVerifyStartDto,
  ) {
    return this.store.loginStart(slug, body.name, body.phone);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login/check')
  loginCheck(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(publicVerifyCheckSchema)) body: PublicVerifyCheckDto,
  ) {
    return this.store.loginCheck(slug, body.phone, body.code);
  }

  @Get('me')
  me(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Query('branchId') branchId?: string,
  ) {
    return this.store.me(slug, bearer(auth), branchId || undefined);
  }

  @Patch('me')
  updateMe(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(storefrontProfileSchema)) body: StorefrontProfileDto,
  ) {
    return this.store.updateProfile(slug, bearer(auth), branchId, body);
  }

  @Delete('me/addresses/:index')
  deleteAddress(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Param('index') index: string,
  ) {
    return this.store.deleteAddress(slug, bearer(auth), Number(index));
  }

  @Get('me/redeem-quote')
  redeemQuote(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Query('branchId') branchId: string,
    @Query('amount') amount: string,
  ) {
    return this.store.redeemQuote(slug, bearer(auth), branchId, Number(amount) || 0);
  }

  // Creates kitchen orders: tighter than the default.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('orders')
  placeOrder(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Body(new ZodValidationPipe(storefrontOrderSchema)) body: StorefrontOrderDto,
  ) {
    return this.store.placeOrder(slug, bearer(auth), body);
  }

  @Get('orders')
  myOrders(@Param('slug') slug: string, @Headers('authorization') auth: string | undefined) {
    return this.store.myOrders(slug, bearer(auth));
  }

  @Get('orders/:id')
  order(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    return this.store.orderStatus(slug, bearer(auth), id);
  }

  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Post('orders/:id/paid')
  paid(
    @Param('slug') slug: string,
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { reference?: string },
  ) {
    const ref = typeof body?.reference === 'string' ? body.reference.trim().slice(0, 40) : undefined;
    return this.store.markPaid(slug, bearer(auth), id, ref);
  }
}
