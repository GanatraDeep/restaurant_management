import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  adminStorefrontAccessSchema,
  type AdminStorefrontAccessDto,
  adminUpdateSubscriptionSchema,
  platformSettingsSchema,
  subscriptionPlanSchema,
  updateSubscriptionPlanSchema,
  type AdminUpdateSubscriptionDto,
  type PlatformSettingsDto,
  type SubscriptionPlanDto,
  type UpdateSubscriptionPlanDto,
  walletAdjustSchema,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { WhatsAppService } from '../../common/whatsapp/whatsapp.service';
import { BillingService } from './billing.service';
import { WalletService } from './wallet.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SkipSubscription } from './skip-subscription.decorator';
import { SuperAdminGuard } from './super-admin.guard';

// F Cartel platform console — plans, trials, and every restaurant's
// subscription. Super admins only (see common/super-admin.ts).
@ApiTags('admin')
@Controller('v1/admin')
// Listed above @Auth() on purpose: class decorators apply bottom-up, so this
// guard is appended after JwtAuthGuard and runs once request.user is set.
@UseGuards(SuperAdminGuard)
@Auth()
@SkipSubscription()
export class AdminController {
  constructor(
    private readonly billing: BillingService,
    private readonly whatsapp: WhatsAppService,
    private readonly wallet: WalletService,
  ) {}

  // A restaurant's WhatsApp message wallet: balance and history…
  @Get('restaurants/:id/wallet')
  restaurantWallet(@Param('id') id: string) {
    return this.wallet.summary(id);
  }

  // …and adding (or taking back) credit by hand, e.g. demo credit.
  @Post('restaurants/:id/wallet')
  async adjustWallet(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(walletAdjustSchema))
    body: { amountMinor: number; note?: string },
  ) {
    await this.wallet.adjust(
      id,
      body.amountMinor,
      body.amountMinor > 0 ? 'CREDIT' : 'DEBIT',
      {
        note:
          body.note ||
          (body.amountMinor > 0
            ? 'Credit from F Cartel'
            : 'Adjusted by F Cartel'),
        userId: user.id,
      },
    );
    return this.wallet.summary(id);
  }

  // Whether guest OTPs can be sent, and a real test message with the
  // gateway's own reply — the quickest way to see why codes don't arrive.
  @Get('whatsapp')
  whatsappStatus() {
    const s = this.whatsapp.settings();
    return {
      configured: !!s,
      url: s?.url ?? null,
      sessionName: s?.session ?? null,
    };
  }

  @Post('whatsapp/test')
  async whatsappTest(@Body() body: { number?: string }) {
    const number = String(body?.number ?? '')
      .replace(/\D/g, '')
      .replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(number)) {
      throw new BadRequestException('Enter a 10-digit mobile number');
    }
    return this.whatsapp.sendText(
      number,
      'F Cartel test message: guest OTPs from your restaurant will arrive like this.',
    );
  }

  @Get('overview')
  overview() {
    return this.billing.overview();
  }

  @Get('settings')
  settings() {
    return this.billing.platformSettings();
  }

  @Patch('settings')
  updateSettings(
    @Body(new ZodValidationPipe(platformSettingsSchema))
    body: PlatformSettingsDto,
  ) {
    return this.billing.updatePlatformSettings(body);
  }

  @Get('plans')
  plans() {
    return this.billing.listAllPlans();
  }

  @Post('plans')
  createPlan(
    @Body(new ZodValidationPipe(subscriptionPlanSchema))
    body: SubscriptionPlanDto,
  ) {
    return this.billing.createPlan(body);
  }

  @Patch('plans/:id')
  updatePlan(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateSubscriptionPlanSchema))
    body: UpdateSubscriptionPlanDto,
  ) {
    return this.billing.updatePlan(id, body);
  }

  @Delete('plans/:id')
  deletePlan(@Param('id') id: string) {
    return this.billing.deletePlan(id);
  }

  @Get('restaurants')
  restaurants(@Query('search') search?: string) {
    return this.billing.listRestaurants(search?.trim() || undefined);
  }

  @Patch('restaurants/:id/subscription')
  updateSubscription(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUpdateSubscriptionSchema))
    body: AdminUpdateSubscriptionDto,
  ) {
    return this.billing.adminUpdateSubscription(id, body);
  }

  @Get('restaurants/:id/storefront')
  storefrontAccess(@Param('id') id: string) {
    return this.billing.storefrontAccess(id);
  }

  // Give a restaurant its storefront for free, block it, or extend it.
  @Patch('restaurants/:id/storefront')
  updateStorefrontAccess(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminStorefrontAccessSchema))
    body: AdminStorefrontAccessDto,
  ) {
    return this.billing.adminStorefront(id, body);
  }

  @Get('payments')
  payments() {
    return this.billing.listAllPayments();
  }
}
