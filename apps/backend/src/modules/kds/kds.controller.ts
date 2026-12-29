import { fitPaper, paperOf } from '../orders/paper';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UsePipes,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  billPreviewSchema,
  billPrintRequestSchema,
  kotItemStatusUpdateSchema,
  rejectKotSchema,
  rejectOrderSchema,
  setPrioritySchema,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { KdsService } from './kds.service';
import { assertMayAdjust } from '../orders/orders.controller';
import type { AutoPrintPoller } from '../orders/kot-print.service';

/** The polling device (?device=&label=&app=1), if the page sends one. */
function poller(
  q: Record<string, string | undefined>,
  since: Date,
): AutoPrintPoller | undefined {
  const id = q.device?.trim();
  if (!id || id.length > 64) return undefined;
  return {
    id,
    label: (q.label ?? '').trim().slice(0, 80) || 'Unknown device',
    app: q.app === '1',
    since: since.getTime(),
  };
}

@ApiTags('kds')
@Controller('v1/kds')
export class KdsController {
  constructor(
    private readonly kdsService: KdsService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  @Auth('kds.manage')
  @Get('stations')
  async listStations(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.listStations(branchId);
  }

  @Auth('kds.manage')
  @Get('tickets')
  async listTickets(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('stationId') stationId?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.listActiveTickets(branchId, stationId);
  }

  // Orders waiting to be accepted - shown on the kitchen screen so they can be
  // answered there.
  @Auth('orders.accept')
  @Get('incoming')
  async listIncoming(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.listIncoming(branchId);
  }

  @Auth('orders.accept')
  @Post('incoming/:id/accept')
  async acceptIncoming(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.acceptIncoming(branchId, id, user.id);
  }

  // Pay-first QR order: the UPI payment arrived — accept and record it.
  @Auth('orders.accept', 'bills.print')
  @Post('incoming/:id/accept-paid')
  async acceptPaidIncoming(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: { reference?: string },
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const reference =
      typeof body?.reference === 'string'
        ? body.reference.trim().slice(0, 40)
        : undefined;
    return this.kdsService.acceptPrepaid(branchId, id, user.id, reference);
  }

  @Auth('orders.accept')
  @Post('incoming/:id/reject')
  @UsePipes(new ZodValidationPipe(rejectOrderSchema))
  async declineIncoming(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { reason } = body as { reason: string };
    return this.kdsService.declineIncoming(branchId, id, user.id, reason);
  }

  // Kitchen progress for the order-taking screens (POS / tables): ticket
  // status only, no guest contact details.
  @Auth('orders.create')
  @Get('progress')
  async progress(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.progress(branchId);
  }

  @Auth('kds.manage')
  @Get('performance')
  async getPerformance(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('date') date?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.getPerformanceReport(branchId, date);
  }

  @Auth('kds.manage')
  @Patch('tickets/:id/status')
  @UsePipes(new ZodValidationPipe(kotItemStatusUpdateSchema))
  async updateStatus(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { status } = body as { status: string };
    return this.kdsService.updateStatus(branchId, id, status, user.id);
  }

  // The kitchen declining a ticket. Needs a reason; a ticket already being
  // cooked can only be rejected by someone who may also cancel orders, and
  // only with an explicit confirmation.
  @Auth('kds.manage')
  @Post('tickets/:id/reject')
  @UsePipes(new ZodValidationPipe(rejectKotSchema))
  async rejectTicket(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { reason, confirmStarted } = body as {
      reason: string;
      confirmStarted?: boolean;
    };
    return this.kdsService.rejectTicket(branchId, id, user.id, {
      reason,
      confirmStarted,
      mayRejectStarted: user.permissions.includes('orders.cancel'),
    });
  }

  @Auth('kds.manage')
  @Patch('tickets/:id/priority')
  @UsePipes(new ZodValidationPipe(setPrioritySchema))
  async setPriority(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { isPriority } = body as { isPriority: boolean };
    return this.kdsService.setPriority(branchId, id, isPriority);
  }

  // The ticket as a page the Kitchen Display prints with the browser.
  @Auth('kds.manage')
  @Get('tickets/:id/kot')
  async ticketKot(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    res.type('html').send(
      // ?paper=58 from the device's printing setting.
      fitPaper(
        await this.kdsService.ticketHtml(branchId, id),
        paperOf(res.req.query.paper),
      ),
    );
  }

  // --- Auto-print (a per-device switch, on whichever screen has the printer).
  // orders.accept: both counter staff and kitchen staff hold it.

  @Auth('orders.accept')
  @Get('auto-print/pending')
  async autoPrintPending(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('since') since: string,
    @Query() q: Record<string, string | undefined>,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const from = new Date(since);
    if (Number.isNaN(from.getTime())) {
      throw new BadRequestException('since must be a date');
    }
    return this.kdsService.pendingAutoPrint(branchId, from, poller(q, from));
  }

  // Orders with counter items (not sent to the kitchen) to print on the
  // counter printer; the counter-slip page claims them, so only one device prints.
  @Auth('orders.accept')
  @Get('auto-print/pending-counter')
  async autoPrintPendingCounter(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('since') since: string,
    @Query() q: Record<string, string | undefined>,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const from = new Date(since);
    if (Number.isNaN(from.getTime())) {
      throw new BadRequestException('since must be a date');
    }
    return this.kdsService.pendingCounterAutoPrint(
      branchId,
      from,
      poller(q, from),
    );
  }

  /** Is a device with auto-print on (the PC with the printer) online? */
  @Auth('orders.create')
  @Get('auto-print/status')
  async autoPrintStatus(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.autoPrintStatus(branchId);
  }

  // A phone / tablet asks for a bill: the auto-print PC prints it when it is
  // online (queued: true), otherwise the phone prints it itself.
  @Auth('bills.print')
  @Post('auto-print/bill-request')
  async requestBillPrint(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { orderId, adjustments } = billPrintRequestSchema.parse(body ?? {});
    const adj = billPreviewSchema.parse(adjustments ?? {});
    assertMayAdjust(user, adj);
    return this.kdsService.requestBillPrint(branchId, orderId, user.id, adj);
  }

  @Auth('orders.accept')
  @Get('auto-print/pending-bills')
  async autoPrintPendingBills(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('since') since: string,
    @Query() q: Record<string, string | undefined>,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const from = new Date(since);
    if (Number.isNaN(from.getTime())) {
      throw new BadRequestException('since must be a date');
    }
    return this.kdsService.pendingBillPrints(branchId, from, poller(q, from));
  }

  @Auth('orders.accept')
  @Post('auto-print/bills/:id/claim')
  async autoPrintClaimBill(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.claimBillPrint(branchId, id);
  }

  @Auth('orders.accept')
  @Post('auto-print/:id/claim')
  async autoPrintClaim(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.claimFirstPrint(branchId, id);
  }

  // The printer didn't take a claimed ticket / counter slip: back in the
  // queue, so the next poll prints it again.
  @Auth('orders.accept')
  @Post('auto-print/:id/release')
  async autoPrintRelease(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.releaseFirstPrint(branchId, id);
  }

  @Auth('orders.accept')
  @Post('auto-print/counter/:orderId/release')
  async autoPrintReleaseCounter(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('orderId') orderId: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.releaseCounterSlip(branchId, orderId);
  }

  @Auth('orders.accept')
  @Get('auto-print/:id/kot')
  async autoPrintKot(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    res.type('html').send(
      // ?paper=58 from the device's printing setting.
      fitPaper(
        await this.kdsService.ticketHtml(branchId, id, true),
        paperOf(res.req.query.paper),
      ),
    );
  }

  // First print of a ticket (409 ALREADY_PRINTED if it already went out).
  @Auth('kds.manage')
  @Post('tickets/:id/print')
  async print(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.print(branchId, id, false);
  }

  // Deliberate extra copy, stamped REPRINT on paper.
  @Auth('kds.manage')
  @Post('tickets/:id/reprint')
  async reprint(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kdsService.print(branchId, id, true);
  }
}
