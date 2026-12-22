import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  loyaltyAdjustSchema,
  loyaltyProgramSchema,
  loyaltyRewardSchema,
  loyaltyTierSchema,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { LoyaltyService } from './loyalty.service';

@ApiTags('loyalty')
@Controller('v1/loyalty')
export class LoyaltyController {
  constructor(
    private readonly loyalty: LoyaltyService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  private async check(user: SessionUser, branchId: string) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
  }

  // --- Program -------------------------------------------------------------

  @Auth('customers.manage')
  @Get('program')
  async program(@CurrentUser() user: SessionUser, @Query('branchId') branchId: string) {
    await this.check(user, branchId);
    const [program, tiers, rewards] = await Promise.all([
      this.loyalty.program(branchId),
      this.loyalty.tiers(branchId),
      this.loyalty.rewards(branchId),
    ]);
    return { program, tiers, rewards };
  }

  @Auth('settings.manage')
  @Put('program')
  async saveProgram(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(loyaltyProgramSchema)) body: never,
  ) {
    await this.check(user, branchId);
    return this.loyalty.saveProgram(branchId, body);
  }

  // --- Tiers ---------------------------------------------------------------

  @Auth('settings.manage')
  @Post('tiers')
  async createTier(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(loyaltyTierSchema)) body: never,
  ) {
    await this.check(user, branchId);
    return this.loyalty.saveTier(branchId, body);
  }

  @Auth('settings.manage')
  @Patch('tiers/:id')
  async updateTier(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(loyaltyTierSchema)) body: never,
  ) {
    await this.check(user, branchId);
    return this.loyalty.saveTier(branchId, body, id);
  }

  @Auth('settings.manage')
  @Delete('tiers/:id')
  async deleteTier(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.check(user, branchId);
    return this.loyalty.deleteTier(branchId, id);
  }

  // --- Rewards -------------------------------------------------------------

  @Auth('settings.manage')
  @Post('rewards')
  async createReward(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(loyaltyRewardSchema)) body: never,
  ) {
    await this.check(user, branchId);
    return this.loyalty.saveReward(branchId, body);
  }

  @Auth('settings.manage')
  @Patch('rewards/:id')
  async updateReward(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(loyaltyRewardSchema)) body: never,
  ) {
    await this.check(user, branchId);
    return this.loyalty.saveReward(branchId, body, id);
  }

  @Auth('settings.manage')
  @Delete('rewards/:id')
  async deleteReward(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.check(user, branchId);
    return this.loyalty.deleteReward(branchId, id);
  }

  // --- Members & reports ---------------------------------------------------

  @Auth('customers.manage')
  @Get('overview')
  async overview(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('days') days?: string,
  ) {
    await this.check(user, branchId);
    const d = Math.min(Math.max(Number(days) || 30, 1), 365);
    return this.loyalty.overview(branchId, d);
  }

  @Auth('customers.manage')
  @Get('members')
  async members(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('search') search?: string,
    @Query('tier') tier?: string,
    @Query('sort') sort?: string,
  ) {
    await this.check(user, branchId);
    return this.loyalty.members(branchId, { search, tier, sort });
  }

  @Auth('customers.manage')
  @Get('activity')
  async activity(@CurrentUser() user: SessionUser, @Query('branchId') branchId: string) {
    await this.check(user, branchId);
    return this.loyalty.activity(branchId);
  }

  /** One member (POS checkout uses this to show balance, tier and rewards). */
  @Auth('orders.create')
  @Get('members/:id')
  async member(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.check(user, branchId);
    return this.loyalty.member(branchId, id);
  }

  @Auth('customers.manage')
  @Post('members/:id/adjust')
  async adjust(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(loyaltyAdjustSchema)) body: never,
  ) {
    await this.check(user, branchId);
    return this.loyalty.adjust(branchId, id, body, user.id);
  }
}
