import { tokenOf } from './token';
import { fitPaper, paperOf } from './paper';
import {
  Body,
  Controller,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UsePipes,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { validInvoiceSignature } from '../../common/invoice-link';
import type { Response } from 'express';
import {
  addOrderItemsSchema,
  billPreviewSchema,
  checkoutSchema,
  createOrderSchema,
  editPaymentsSchema,
  reopenPaidSchema,
  cancelOrderSchema,
  deleteOrdersSchema,
  mergeOrdersSchema,
  refundSchema,
  rejectOrderSchema,
  removeOrderItemSchema,
  updateOrderItemSchema,
  updateOrderSchema,
  type BillPreviewDto,
  type CheckoutDto,
  type EditPaymentsDto,
  type ReopenPaidDto,
  type RemoveOrderItemDto,
  type UpdateOrderDto,
  type UpdateOrderItemDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import {
  buildKotTestSlip,
  buildOpenDrawer,
  buildReceiptEscPosJob,
  buildTestSlip,
  resolveProfile,
  type EscposReceiptOrder,
  type PrintResult,
} from './escpos-receipt';
import { probeNetworkPrinter } from './escpos-network';
import {
  PrinterNotFoundError,
  findPrinterDescriptor,
  probeCharDevices,
} from './escpos-usb';
import { KotPrintService, tableLabel } from './kot-print.service';
import {
  sendToBranchPrinter,
  type BranchPrinterTarget,
} from './printer-transport';
import { OrdersService } from './orders.service';
import { buildKotHtml } from './kot.html';
import { buildReceiptHtml } from './receipt.html';
import { mergeBillLines } from './bill-lines';
import { buildInvoicePageHtml } from './invoice-page.html';
import { randomBytes } from 'node:crypto';
import { VerifactuService } from '../verifactu/verifactu.service';

type ReceiptData = Awaited<ReturnType<OrdersService['getReceiptData']>>;

function branchPrinterProfile(branch: {
  printerPaperWidthMm: number;
  printerCodepage: string;
  printerColumns: number | null;
}) {
  return resolveProfile({
    paperWidthMm: branch.printerPaperWidthMm,
    codepage: branch.printerCodepage,
    columns: branch.printerColumns,
  });
}

// Figures that replace the stored ones on a printed bill (an open order's
// bill is priced from what the cashier entered, not from what is saved yet).
type BillOverrides = {
  subtotal: number;
  discountAmount: number;
  discountPercent: number;
  taxAmount: number;
  tipAmount: number;
  deliveryFee: number;
  takeawayCharge: number;
  loyaltyPointsRedeemed: number;
  loyaltyDiscountAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  isProvisional: boolean;
};

function toEscposOrder(
  order: ReceiptData,
  overrides?: BillOverrides,
): EscposReceiptOrder {
  return {
    app: order.aggregatorAccount
      ? {
          name: order.aggregatorAccount.name,
          ref: order.aggregatorRef,
          hidePrices: order.aggregatorAccount.hideBillPrices,
          gstByApp: order.aggregatorAccount.gstByAggregator,
        }
      : null,
    orderNumber: order.orderNumber,
    type: order.type,
    createdAt: order.createdAt,
    table: order.table ? { label: tableLabel(order.table) } : null,
    customer: order.customer
      ? { name: order.customer.name ?? 'Guest', phone: order.customer.phone }
      : null,
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    taxAmount: Number(order.taxAmount),
    tipAmount: Number(order.tipAmount),
    deliveryFee: Number(order.deliveryFee),
    takeawayCharge: Number(order.takeawayCharge),
    loyaltyPointsRedeemed: order.loyaltyPointsRedeemed,
    loyaltyDiscountAmount: Number(order.loyaltyDiscountAmount),
    totalAmount: Number(order.totalAmount),
    ...overrides,
    // The same dish ordered in another round reads as one line on the bill.
    items: mergeBillLines(
      order.items.map((item) => ({
        nameSnapshot: item.nameSnapshot,
        quantity: item.quantity,
        unitPriceSnapshot: Number(item.unitPriceSnapshot),
        lineTotal: Number(item.lineTotal),
        taxRateSnapshot: Number(item.taxRateSnapshot),
        modifiers: item.modifiers.map((m) => ({
          nameSnapshot: m.nameSnapshot,
          priceAdjSnapshot: Number(m.priceAdjSnapshot),
        })),
      })),
    ),
    payments: order.payments.map((p) => ({
      method: p.method,
      amount: Number(p.amount),
      tendered: p.tendered ? Number(p.tendered) : null,
      changeGiven: p.changeGiven ? Number(p.changeGiven) : null,
    })),
  };
}

// Typing a discount or coupon onto a bill needs discounts.apply, whether it is
// being previewed, printed or charged.
export function assertMayAdjust(user: SessionUser, adj: BillPreviewDto) {
  if (
    ((adj.discountPercent ?? 0) > 0 ||
      (adj.discountFlat ?? 0) > 0 ||
      !!adj.couponCode) &&
    !user.permissions.includes('discounts.apply')
  ) {
    throw new ForbiddenException(
      'Missing permission to apply a discount at checkout',
    );
  }
}

@ApiTags('orders')
@Controller('v1/orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly branchAccess: BranchAccessService,
    private readonly kotPrint: KotPrintService,
    private readonly verifactu: VerifactuService,
  ) {}

  @Auth('orders.create')
  @Get()
  async listOpen(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('tableId') tableId?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.listOpen(branchId, tableId);
  }

  @Auth('orders.create')
  @Get('manage')
  async listForManagement(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('tab') tab?: 'pending' | 'active' | 'due' | 'history',
    @Query('channel') channel?: 'STAFF' | 'ONLINE',
    @Query('type') type?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.listForManagement(branchId, {
      tab,
      channel,
      type,
    });
  }

  // POS takeaway / delivery: the number typed for the order fills in a
  // returning guest's name (and address). Only what the order needs.
  @Auth('orders.create')
  @Get('customer-lookup')
  async customerLookup(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Query('phone') phone: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return {
      customer: await this.ordersService.lookupCustomer(branchId, phone ?? ''),
    };
  }

  @Auth('orders.create')
  @Get(':id')
  async getOrder(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.getOrder(branchId, id);
  }

  @Auth('orders.create')
  @Post()
  @UsePipes(new ZodValidationPipe(createOrderSchema))
  async createOrder(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.createOrder(branchId, user.id, body as never);
  }

  @Auth('orders.edit')
  @Post(':id/items')
  @UsePipes(new ZodValidationPipe(addOrderItemsSchema))
  async addItems(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { items } = body as { items: never };
    return this.ordersService.addItems(branchId, id, items);
  }

  @Auth('orders.accept')
  @Post(':id/accept')
  async accept(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.acceptOrder(branchId, id, user.id);
  }

  @Auth('orders.accept')
  @Post(':id/reject')
  @UsePipes(new ZodValidationPipe(rejectOrderSchema))
  async reject(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { reason } = body as { reason: string };
    return this.ordersService.rejectOrder(branchId, id, user.id, reason);
  }

  @Auth('orders.cancel')
  @Post(':id/cancel')
  async cancel(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body?: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { reason, confirmStarted, source } = cancelOrderSchema
      .partial()
      .parse(body ?? {});
    return this.ordersService.cancelOrder(branchId, id, user.id, reason, {
      confirmStarted,
      source,
    });
  }

  // --- Bill corrections (open bills only) -----------------------------------
  // Paid bills are never edited in place: they go through refund (money and,
  // where chosen, stock), which keeps the ledger and audit trail intact.

  @Auth('orders.edit')
  @Patch(':id')
  @UsePipes(new ZodValidationPipe(updateOrderSchema))
  async update(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.updateOrder(
      branchId,
      id,
      user.id,
      body as UpdateOrderDto,
    );
  }

  @Auth('orders.edit')
  @Patch(':id/items/:itemId')
  @UsePipes(new ZodValidationPipe(updateOrderItemSchema))
  async updateItem(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.updateOrderItem(
      branchId,
      id,
      itemId,
      user.id,
      body as UpdateOrderItemDto,
      user,
    );
  }

  @Auth('orders.edit')
  @Post(':id/items/:itemId/remove')
  @UsePipes(new ZodValidationPipe(removeOrderItemSchema))
  async removeItem(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.removeOrderItem(
      branchId,
      id,
      itemId,
      user.id,
      (body as RemoveOrderItemDto).reason,
      (body as RemoveOrderItemDto).keepOpen,
      user,
      (body as RemoveOrderItemDto).approval,
    );
  }

  // What discount checkout would apply right now (happy hour and/or a
  // coupon), so the bill screen shows the real amount due before paying.
  @Auth('bills.print')
  @Post(':id/discount-preview')
  async discountPreview(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: { couponCode?: string },
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    if (body?.couponCode && !user.permissions.includes('discounts.apply')) {
      throw new ForbiddenException('Missing permission to apply a coupon');
    }
    return this.ordersService.previewDiscount(branchId, id, body?.couponCode);
  }

  // The bill as it would settle right now, priced by the server. Read-only.
  @Auth('bills.print')
  @Post(':id/bill-preview')
  @UsePipes(new ZodValidationPipe(billPreviewSchema))
  async billPreview(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const adj = body as BillPreviewDto;
    assertMayAdjust(user, adj);
    return this.ordersService.previewBill(branchId, id, adj);
  }

  @Auth('bills.print')
  @Post(':id/checkout')
  @UsePipes(new ZodValidationPipe(checkoutSchema))
  async checkout(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const dto = body as CheckoutDto;
    assertMayAdjust(user, dto);
    // `bills.print` (required above) only covers settling a bill at its
    // already-priced total — discounting it further is a distinct,
    // separately-grantable permission (see packages/types/src/permissions.ts;
    // WAITER holds bills.print but not discounts.apply by default). Without
    // this check, any role that can checkout could zero out a bill via
    // discountPercent=100, bypassing the manager/cashier-only control.
    // A coupon code is a discount too, so it needs the same permission
    // (the automatic happy-hour discount does not — no one chooses it).
    if (
      ((dto.discountPercent ?? 0) > 0 ||
        (dto.discountFlat ?? 0) > 0 ||
        !!dto.couponCode ||
        !!dto.restAsDiscount) &&
      !user.permissions.includes('discounts.apply')
    ) {
      throw new ForbiddenException(
        'Missing permission to apply a discount at checkout',
      );
    }
    return this.ordersService.checkout(branchId, id, user.id, dto, {
      actor: user,
    });
  }

  // Owner / administrator (checked in the service): change how a paid bill
  // was paid, or reopen it to change its items.
  @Auth('orders.edit')
  @Post(':id/payments/edit')
  @UsePipes(new ZodValidationPipe(editPaymentsSchema))
  async editPayments(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.editPaidPayments(
      branchId,
      id,
      user,
      body as EditPaymentsDto,
    );
  }

  @Auth('orders.edit')
  @Post(':id/reopen')
  @UsePipes(new ZodValidationPipe(reopenPaidSchema))
  async reopen(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.reopenPaidOrder(
      branchId,
      id,
      user,
      (body as ReopenPaidDto).reason,
    );
  }

  // The bill / receipt page. For an open order it is the BILL as priced from
  // the adjustments in the query (same fields as bill-preview) and says
  // "payment pending"; for a paid order it is the receipt. Either way it only
  // reads: printing it any number of times never charges or closes anything.
  @Auth('bills.print')
  @Get(':id/receipt')
  async receipt(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const adj = billPreviewSchema.parse(query);
    assertMayAdjust(user, adj);
    const { order, overrides } = await this.ordersService.getBillForPrint(
      branchId,
      id,
      adj,
    );
    if (overrides.isProvisional) {
      await this.ordersService.recordBillPrinted(branchId, id, user.id);
    }
    const html = await this.receiptPage(
      order,
      overrides,
      paperOf(res.req.query.paper),
    );
    res.type('html').send(
      // ?paper=58 from the device's printing setting.
      fitPaper(html, paperOf(res.req.query.paper)),
    );
  }

  /** The bill / receipt page for an order already loaded by getBillForPrint. */
  private async receiptPage(
    order: Awaited<ReturnType<OrdersService['getBillForPrint']>>['order'],
    overrides: Awaited<
      ReturnType<OrdersService['getBillForPrint']>
    >['overrides'],
    paper: ReturnType<typeof paperOf>,
  ) {
    return buildReceiptHtml({
      paper,
      token: order.branch.tokenEnabled ? tokenOf(order.orderNumber) : null,
      restaurantName: order.branch.restaurant.name,
      currency: order.branch.restaurant.currency,
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        phone: order.branch.phone,
        gstNumber: order.branch.gstNumber,
        taxRegime: order.branch.taxRegime,
        taxMode: order.branch.taxMode,
        taxLabel: order.branch.taxLabel,
        taxId: order.branch.taxId,
      },
      timeZone: order.branch.restaurant.timezone,
      footer: order.branch.restaurant.receiptFooter,
      upi: order.branch.restaurant.upiVpa
        ? {
            vpa: order.branch.restaurant.upiVpa,
            payeeName:
              order.branch.restaurant.upiPayeeName ||
              order.branch.restaurant.name,
          }
        : null,
      order: {
        ...toEscposOrder(order, overrides),
        cashier: order.createdBy?.name ?? null,
        verifactu: overrides.isProvisional
          ? null
          : await this.verifactu.qrForOrder(order.id),
      },
    });
  }

  // Public link to an order's bill (sent to the guest on WhatsApp). Needs the
  // signature from the link, no sign-in; read-only, never marks anything.
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('public/invoice/:id')
  async publicInvoice(
    @Param('id') id: string,
    @Query('s') sig: string | undefined,
    @Res() res: Response,
  ) {
    if (!validInvoiceSignature(id, sig))
      throw new NotFoundException('Bill not found');
    const found = await this.ordersService.branchOfOrder(id);
    if (!found) throw new NotFoundException('Bill not found');
    const { order, overrides } = await this.ordersService.getBillForPrint(
      found.branchId,
      id,
      {},
    );
    const r = order.branch.restaurant;
    const nonce = randomBytes(16).toString('base64');
    const html = buildInvoicePageHtml({
      nonce,
      restaurantName: r.name,
      logoUrl: r.logoUrl,
      token: order.branch.tokenEnabled ? tokenOf(order.orderNumber) : null,
      currency: r.currency,
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        phone: order.branch.phone,
        gstNumber: order.branch.gstNumber,
        taxRegime: order.branch.taxRegime,
        taxMode: order.branch.taxMode,
        taxLabel: order.branch.taxLabel,
        taxId: order.branch.taxId,
      },
      timeZone: r.timezone,
      footer: r.receiptFooter,
      upi: r.upiVpa
        ? { vpa: r.upiVpa, payeeName: r.upiPayeeName || r.name }
        : null,
      order: {
        ...toEscposOrder(order, overrides),
        cashier: order.createdBy?.name ?? null,
      },
    });
    // A page of its own: its one script runs by nonce; the logo may be on another host.
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.type('html').send(html);
  }

  // Counter slip: items not sent to the kitchen (water, soft drinks), for the
  // counter printer. new=1: only items not printed on a slip yet.
  @Auth('orders.create')
  @Get(':id/counter-slip')
  async counterSlip(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('new') onlyNew: string | undefined,
    @Res() res: Response,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const html = await this.kotPrint.counterSlipHtml(
      branchId,
      id,
      onlyNew === '1',
    );
    res.type('html').send(fitPaper(html, paperOf(res.req.query.paper)));
  }

  @Auth('orders.create')
  // Read-only: how many items the counter slip would print (0 = don't print).
  @Get(':id/counter-plan')
  async counterPlan(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('new') onlyNew: string | undefined,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kotPrint.counterSlipCount(branchId, id, onlyNew === '1');
  }

  @Auth('orders.create')
  @Get(':id/kot-plan')
  async kotPlan(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('new') onlyNew: string | undefined,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kotPrint.orderKotPlan(branchId, id, onlyNew === '1');
  }

  @Auth('orders.create')
  @Get(':id/kot')
  async kot(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    // new=1: only the round just sent (POS "Save & Print KOT").
    @Query('new') onlyNew: string | undefined,
    @Res() res: Response,
    // station=<id> or "none": only that station's slip (its own printer).
    @Query('station') station?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const html = await this.kotPrint.orderKotHtml(
      branchId,
      id,
      onlyNew === '1',
      station || undefined,
    );
    res.type('html').send(
      // ?paper=58 from the device's printing setting.
      fitPaper(html, paperOf(res.req.query.paper)),
    );
  }

  // Correction slip after − / remove on a dish the kitchen already has on a
  // printed KOT. Only printed when staff tap "Print correction KOT"; the POS
  // passes what the change response said.
  @Auth('orders.create')
  @Get(':id/kot-correction')
  async kotCorrection(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('item') item: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Res() res: Response,
    @Query('note') note?: string,
    @Query('kot') kot?: string,
    @Query('station') station?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const count = (v: string | undefined) => {
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 && n <= 999 ? n : null;
    };
    const [a, b] = [count(from), count(to)];
    const name = String(item ?? '')
      .trim()
      .slice(0, 120);
    if (!name || a === null || b === null || b >= a) {
      throw new BadRequestException('Nothing to correct');
    }
    const html = await this.kotPrint.correctionHtml(branchId, id, {
      itemName: name,
      note: note ? String(note).slice(0, 200) : null,
      from: a,
      to: b,
      kotNo: count(kot) || null,
      stationName: station ? String(station).slice(0, 60) : null,
    });
    res.type('html').send(fitPaper(html, paperOf(res.req.query.paper)));
  }

  // --- Direct-USB thermal printing (ESC/POS) ---------------------------------
  // Ported from nodedr-pos, which has real hardware to verify against; this
  // app's transport/byte-building code is identical in structure (see
  // escpos-usb.ts/escpos-receipt.ts file comments) but has only been
  // structurally verified here (module loads, correct 503 with no printer
  // attached) — no physical thermal printer in this dev environment.

  @Auth('bills.print')
  @Get('print/diagnostics')
  async printDiagnostics(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId?: string,
  ) {
    const lpDevices = await probeCharDevices();
    const libusbPrinter = findPrinterDescriptor();
    let network: {
      host: string;
      port: number;
      reachable: boolean;
      error: string | null;
    } | null = null;
    let connection = 'USB';
    if (branchId) {
      await this.branchAccess.assertAccess(user.restaurantId, branchId);
      const target = await this.ordersService.printerTarget(branchId);
      connection = target.printerConnection;
      if (connection === 'NETWORK' && target.printerHost) {
        network = {
          host: target.printerHost,
          port: target.printerPort,
          ...(await probeNetworkPrinter({
            host: target.printerHost,
            port: target.printerPort,
          })),
        };
      }
    }
    const canPrint =
      connection === 'NETWORK'
        ? network?.reachable === true
        : lpDevices.length > 0 || libusbPrinter !== null;
    return {
      connection,
      lpDevices,
      libusbPrinter,
      network,
      canPrint,
      notes: canPrint
        ? []
        : connection === 'NETWORK'
          ? [
              network
                ? `Cannot reach ${network.host}:${network.port} from the server${network.error ? ` (${network.error})` : ''}.`
                : 'Network printing is selected but no printer address is set.',
            ]
          : [
              'No printer detected. On the till, check `lsusb` lists it and `ls -l /dev/usb/lp0` exists; the backend container needs the USB passthrough from docker-compose.yml (Linux host only). A server in the cloud cannot reach a USB or LAN printer - use a network printer the server can reach, or the browser print buttons.',
            ],
    };
  }

  // A sample kitchen ticket for checking browser printing (Settings →
  // Printing): paper width, margins and how dark it comes out.
  @Auth('bills.print')
  @Get('print/sample-kot')
  sampleKot(@Res() res: Response) {
    const html = buildKotHtml({
      branchName: 'Test print',
      ticket: { number: 'K-0001', station: null, reprint: 0, kotNo: 23 },
      order: {
        orderNumber: 'TEST-0001',
        type: 'DINE_IN',
        createdAt: new Date(),
        table: { label: 'T8' },
        customer: null,
        items: [
          {
            nameSnapshot: 'Paneer Tikka',
            quantity: 2,
            kitchenNote: 'Less spicy',
            modifiers: [{ nameSnapshot: 'Extra mint chutney' }],
          },
          {
            nameSnapshot: 'Butter Naan',
            quantity: 4,
            kitchenNote: null,
            modifiers: [],
          },
          {
            nameSnapshot: 'Masala Chaas',
            quantity: 1,
            kitchenNote: null,
            modifiers: [],
          },
        ],
      },
    });
    res.type('html').send(
      // ?paper=58 from the device's printing setting.
      fitPaper(html, paperOf(res.req.query.paper)),
    );
  }

  // Test slip. kind=kot prints a sample kitchen ticket so the kitchen printer
  // can be checked end to end (paper width, code page, wording).
  @Auth('bills.print')
  @Post('print/test')
  async printTest(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId?: string,
    @Query('kind') kind?: string,
  ) {
    let profile = resolveProfile();
    let target: BranchPrinterTarget = {
      printerConnection: 'USB',
      printerHost: null,
      printerPort: 9100,
    };
    if (branchId) {
      await this.branchAccess.assertAccess(user.restaurantId, branchId);
      profile = await this.ordersService.printerProfile(branchId);
      target = await this.ordersService.printerTarget(branchId);
    }
    const buffer =
      kind === 'kot'
        ? buildKotTestSlip(profile).buffer
        : buildTestSlip(profile);
    await this.deliver(target, buffer);
    return { ok: true, profile };
  }

  // Opens the cash drawer wired to the thermal printer ("No sale" / test).
  @Auth('bills.print')
  @Post('print/drawer')
  async openDrawer(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId?: string,
  ) {
    let target: BranchPrinterTarget = {
      printerConnection: 'USB',
      printerHost: null,
      printerPort: 9100,
    };
    if (branchId) {
      await this.branchAccess.assertAccess(user.restaurantId, branchId);
      target = await this.ordersService.printerTarget(branchId);
    }
    await this.deliver(target, buildOpenDrawer());
    return { ok: true };
  }

  // Bill on the thermal printer: native ESC/POS text, branch paper width and
  // code page (`width` = 58|80 overrides the branch setting for this job).
  @Auth('bills.print')
  @Post(':id/print/usb')
  async printUsb(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('width') width?: string,
    @Query('drawer') drawer?: string,
    @Query() query: Record<string, string> = {},
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const adj = billPreviewSchema.parse(query);
    assertMayAdjust(user, adj);
    const { order, overrides } = await this.ordersService.getBillForPrint(
      branchId,
      id,
      adj,
    );
    if (overrides.isProvisional) {
      await this.ordersService.recordBillPrinted(branchId, id, user.id);
    }
    const stored = branchPrinterProfile(order.branch);
    const profile =
      width === '58' || width === '80'
        ? resolveProfile({
            paperWidthMm: Number(width),
            codepage: stored.codepage,
          })
        : stored;
    const job = buildReceiptEscPosJob({
      restaurantName: order.branch.restaurant.name,
      currency: order.branch.restaurant.currency,
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        phone: order.branch.phone,
        gstNumber: order.branch.gstNumber,
        taxRegime: order.branch.taxRegime,
        taxMode: order.branch.taxMode,
        taxLabel: order.branch.taxLabel,
        taxId: order.branch.taxId,
      },
      order: {
        ...toEscposOrder(order, overrides),
        verifactu: overrides.isProvisional
          ? null
          : await this.verifactu.qrForOrder(order.id),
      },
      profile,
      // A bill handed over before payment never pops the till.
      openDrawer: drawer === 'true' && !overrides.isProvisional,
    });
    return this.sendJob(job, order.branch);
  }

  // Kitchen tickets of an order on the thermal printer: one ticket per kitchen
  // round/station, only those not printed yet. A repeat call answers 409
  // ALREADY_PRINTED instead of printing a duplicate; `reprint=true` prints
  // every ticket again, stamped REPRINT.
  @Auth('orders.create')
  @Post(':id/print/kot')
  async printKot(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('reprint') reprint?: string,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.kotPrint.printOrder(branchId, id, reprint === 'true');
  }

  // Kept for older clients; same behaviour as POST :id/print/kot.
  @Auth('orders.create')
  @Post(':id/print/kot/usb')
  async printKotUsb(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Query('reprint') reprint?: string,
  ) {
    return this.printKot(user, branchId, id, reprint);
  }

  private async deliver(target: BranchPrinterTarget, buffer: Buffer) {
    try {
      await sendToBranchPrinter(target, buffer);
    } catch (err) {
      if (err instanceof PrinterNotFoundError) {
        throw new ServiceUnavailableException(err.message);
      }
      throw err;
    }
  }

  private async sendJob(job: PrintResult, target: BranchPrinterTarget) {
    await this.deliver(target, job.buffer);
    return {
      ok: true,
      // Non-empty when the code page could not represent some characters;
      // the ticket says so on paper and the UI offers the browser fallback.
      unsupportedChars: job.unsupportedChars,
    };
  }

  @Auth('refunds.process')
  @Post(':id/refund')
  @UsePipes(new ZodValidationPipe(refundSchema))
  async refund(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    return this.ordersService.refund(branchId, id, user.id, body as never);
  }

  @Auth('orders.delete')
  @Post('delete-bulk')
  @UsePipes(new ZodValidationPipe(deleteOrdersSchema))
  async deleteBulk(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { orderIds, password } = body as {
      orderIds: string[];
      password: string;
    };
    return this.ordersService.deleteFinishedOrders(
      branchId,
      user,
      orderIds,
      password,
    );
  }

  @Auth('orders.edit')
  @Post(':id/merge')
  @UsePipes(new ZodValidationPipe(mergeOrdersSchema))
  async merge(
    @CurrentUser() user: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await this.branchAccess.assertAccess(user.restaurantId, branchId);
    const { sourceOrderId } = body as { sourceOrderId: string };
    return this.ordersService.mergeOrders(branchId, id, sourceOrderId);
  }
}
