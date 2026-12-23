import {
  BadRequestException,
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
  aggregatorAccountSchema,
  aggregatorAdjustmentSchema,
  aggregatorPayoutSchema,
  aggregatorPricesSchema,
  type AggregatorAccountDto,
  type AggregatorAdjustmentDto,
  type AggregatorPayoutDto,
  type AggregatorPricesDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { ManualAggregatorsService } from './manual-aggregators.service';

/** Food apps entered by hand: setup, prices, and payout reconciliation. */
@ApiTags('food-apps')
@Controller('v1/food-apps')
export class ManualAggregatorsController {
  constructor(
    private readonly apps: ManualAggregatorsService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  private async branch(u: SessionUser, branchId: string | undefined) {
    if (!branchId) throw new BadRequestException('branchId is required');
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return branchId;
  }

  /** Every signed-in user: the POS shows the app buttons and prices. */
  @Auth()
  @Get()
  async list(@CurrentUser() u: SessionUser, @Query('branchId') b?: string) {
    return this.apps.list(await this.branch(u, b));
  }

  @Auth('settings.manage')
  @Post()
  async create(
    @CurrentUser() u: SessionUser,
    @Query('branchId') b: string | undefined,
    @Body(new ZodValidationPipe(aggregatorAccountSchema))
    body: AggregatorAccountDto,
  ) {
    return this.apps.create(await this.branch(u, b), body);
  }

  @Auth('settings.manage')
  @Patch(':id')
  async update(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') b: string | undefined,
    @Body(new ZodValidationPipe(aggregatorAccountSchema))
    body: AggregatorAccountDto,
  ) {
    return this.apps.update(await this.branch(u, b), id, body);
  }

  @Auth('settings.manage')
  @Delete(':id')
  async remove(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') b?: string,
  ) {
    return this.apps.remove(await this.branch(u, b), id);
  }

  @Auth('menu.manage')
  @Put(':id/prices')
  async savePrices(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') b: string | undefined,
    @Body(new ZodValidationPipe(aggregatorPricesSchema))
    body: AggregatorPricesDto,
  ) {
    return this.apps.savePrices(await this.branch(u, b), id, body);
  }

  // ------------------------------------------------------- Reconciliation

  @Auth('reports.financial.view')
  @Get('payouts/summary')
  async summary(
    @CurrentUser() u: SessionUser,
    @Query('branchId') b: string | undefined,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.apps.summary(await this.branch(u, b), from, to);
  }

  @Auth('reports.financial.view')
  @Get('payouts/orders')
  async orders(
    @CurrentUser() u: SessionUser,
    @Query('branchId') b: string | undefined,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('appId') appId?: string,
  ) {
    return this.apps.orders(await this.branch(u, b), from, to, appId);
  }

  @Auth('settings.manage')
  @Post('adjustments')
  async addAdjustment(
    @CurrentUser() u: SessionUser,
    @Query('branchId') b: string | undefined,
    @Body(new ZodValidationPipe(aggregatorAdjustmentSchema))
    body: AggregatorAdjustmentDto,
  ) {
    return this.apps.addAdjustment(await this.branch(u, b), u, body);
  }

  @Auth('settings.manage')
  @Delete('adjustments/:id')
  async removeAdjustment(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') b?: string,
  ) {
    return this.apps.removeAdjustment(await this.branch(u, b), id);
  }

  @Auth('settings.manage')
  @Post('payouts')
  async addPayout(
    @CurrentUser() u: SessionUser,
    @Query('branchId') b: string | undefined,
    @Body(new ZodValidationPipe(aggregatorPayoutSchema))
    body: AggregatorPayoutDto,
  ) {
    return this.apps.addPayout(await this.branch(u, b), u, body);
  }

  @Auth('settings.manage')
  @Delete('payouts/:id')
  async removePayout(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') b?: string,
  ) {
    return this.apps.removePayout(await this.branch(u, b), id);
  }
}
