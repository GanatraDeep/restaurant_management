import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { permissionSatisfied } from '@nodedr-restaurant/types';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { localMinuteAndDay } from '../../common/time';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountingService } from '../accounting/accounting.service';
import type { CsvValue } from './csv';

export interface ReportResult {
  key: string;
  title: string;
  columns: string[];
  rows: CsvValue[][];
}

export const REPORT_CATALOG = [
  { key: 'sales-daily', title: 'Daily sales', group: 'Sales' },
  { key: 'sales-orders', title: 'Order-wise sales', group: 'Sales' },
  { key: 'sales-monthly', title: 'Monthly sales', group: 'Sales' },
  { key: 'sales-by-item', title: 'Sales by item', group: 'Sales' },
  { key: 'sales-by-category', title: 'Sales by category', group: 'Sales' },
  { key: 'popular-items', title: 'Popular items', group: 'Sales' },
  { key: 'slow-movers', title: 'Slow movers', group: 'Sales' },
  { key: 'payment-methods', title: 'Payment methods', group: 'Sales' },
  { key: 'discounts', title: 'Discounts & coupons', group: 'Sales' },
  { key: 'food-apps', title: 'Food apps (aggregators)', group: 'Sales' },
  { key: 'tax', title: 'Tax (GST) summary', group: 'Tax' },
  { key: 'sales-by-hour', title: 'Sales by hour', group: 'Analytics' },
  { key: 'peak-hours', title: 'Peak hours', group: 'Analytics' },
  { key: 'food-cost', title: 'Food cost & margins', group: 'Analytics' },
  { key: 'customers', title: 'Top customers', group: 'Customers' },
  { key: 'retention', title: 'New vs returning customers', group: 'Customers' },
  { key: 'staff-sales', title: 'Staff sales', group: 'Staff' },
  {
    key: 'removed-items',
    title: 'Removed items & bill changes',
    group: 'Staff',
  },
  { key: 'table-turnover', title: 'Table turnover', group: 'Operations' },
  { key: 'reservations', title: 'Reservations', group: 'Operations' },
  { key: 'delivery', title: 'Deliveries', group: 'Operations' },
  { key: 'waste', title: 'Waste', group: 'Inventory' },
  {
    key: 'inventory-valuation',
    title: 'Inventory valuation',
    group: 'Inventory',
  },
] as const;

// Payment modes in the order owners read them (Petpooja's day summary).
const PAYMENT_METHOD_ORDER = [
  'CASH',
  'CARD',
  'UPI',
  'WALLET',
  'BANK_TRANSFER',
  'GIFT_CARD',
  'STORE_CREDIT',
  'OTHER',
  'AGGREGATOR',
] as const;
const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  UPI: 'UPI',
  WALLET: 'Wallet',
  BANK_TRANSFER: 'Bank transfer',
  GIFT_CARD: 'Gift card',
  STORE_CREDIT: 'Store credit',
  OTHER: 'Other',
  AGGREGATOR: 'Food apps',
};

// Reports that expose revenue / sales totals. They need the dedicated
// dashboard.sales.view permission on top of reports.access, so granting
// reports.access (e.g. to an inventory manager) never leaks sales figures.
export const SALES_REPORT_KEYS: ReadonlySet<string> = new Set([
  'sales-daily',
  'sales-orders',
  'sales-monthly',
  'sales-by-item',
  'sales-by-category',
  'popular-items',
  'slow-movers',
  'payment-methods',
  'discounts',
  'tax',
  'peak-hours',
  'sales-by-hour',
  'food-cost',
  'customers',
  'retention',
  'staff-sales',
  'removed-items',
]);

export function canViewReport(
  permissions: readonly string[],
  key: string,
): boolean {
  return (
    !SALES_REPORT_KEYS.has(key) ||
    permissionSatisfied(permissions, 'dashboard.sales.view')
  );
}

export function assertCanViewReport(
  permissions: readonly string[],
  key: string,
): void {
  if (!canViewReport(permissions, key)) {
    throw new ForbiddenException('Missing permission: dashboard.sales.view');
  }
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** The three channels owners compare: a table order (POS or QR), takeaway (counter, kiosk, QR pick-up) or delivery. */
export function salesChannel(o: {
  type: string;
  tableId: string | null;
  deliveryAddress: string | null;
}): 'Dine-in' | 'Takeaway' | 'Delivery' {
  if (o.type === 'DELIVERY' || o.deliveryAddress) return 'Delivery';
  if (o.type === 'DINE_IN' || o.tableId) return 'Dine-in';
  return 'Takeaway';
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: BranchTimeService,
    private readonly accounting: AccountingService,
  ) {}

  catalog(permissions: readonly string[]) {
    return REPORT_CATALOG.filter((r) => canViewReport(permissions, r.key));
  }

  async run(
    key: string,
    branchId: string,
    from: string,
    to: string,
  ): Promise<ReportResult> {
    const entry = REPORT_CATALOG.find((r) => r.key === key);
    if (!entry) throw new BadRequestException(`Unknown report "${key}"`);
    for (const d of [from, to]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))
        throw new BadRequestException('from and to must be YYYY-MM-DD');
    }
    if (to < from)
      throw new BadRequestException('"to" cannot be before "from"');
    if (Date.parse(to) - Date.parse(from) > 366 * 86_400_000)
      throw new BadRequestException('Choose a range of at most one year');

    // Report days follow the branch's shift timings (a bill settled at
    // 01:00 after a late night still counts for the evening before).
    const day = await this.time.dayForBranch(branchId);
    const tz = day.tz;
    const range = day.range(from, to);
    const base = { key, title: entry.title };
    const out = (columns: string[], rows: CsvValue[][]) => ({
      ...base,
      columns,
      rows,
    });

    switch (key) {
      case 'sales-daily': {
        const orders = await this.prisma.order.findMany({
          where: { branchId, status: 'PAID', billedAt: range },
          select: {
            billedAt: true,
            totalAmount: true,
            tipAmount: true,
            taxAmount: true,
            discountAmount: true,
            // How it was paid, like Petpooja's day summary. A part payment
            // taken on an earlier day still counts on the day the bill closed,
            // so each row's modes add up to its sales + tips.
            payments: { select: { method: true, amount: true } },
          },
        });
        type Row = {
          n: number;
          sales: number;
          tax: number;
          disc: number;
          tips: number;
          paid: Map<string, number>;
        };
        const byDay = new Map<string, Row>();
        const used = new Set<string>(['CASH', 'CARD', 'UPI']);
        for (const o of orders) {
          const d = day.dateOf(o.billedAt!);
          const row = byDay.get(d) ?? {
            n: 0,
            sales: 0,
            tax: 0,
            disc: 0,
            tips: 0,
            paid: new Map<string, number>(),
          };
          row.n++;
          row.sales += Number(o.totalAmount) - Number(o.tipAmount);
          row.tax += Number(o.taxAmount);
          row.disc += Number(o.discountAmount);
          row.tips += Number(o.tipAmount);
          for (const p of o.payments) {
            used.add(p.method);
            row.paid.set(
              p.method,
              (row.paid.get(p.method) ?? 0) + Number(p.amount),
            );
          }
          byDay.set(d, row);
        }
        const methods = PAYMENT_METHOD_ORDER.filter((m) => used.has(m));
        const rows = [...byDay.entries()].sort();
        const total = (pick: (r: Row) => number) =>
          round2(rows.reduce((s, [, r]) => s + pick(r), 0));
        const line = (
          label: string,
          get: (pick: (r: Row) => number) => number,
        ) => [
          label,
          get((r) => r.n),
          get((r) => r.sales),
          get((r) => r.tax),
          get((r) => r.disc),
          get((r) => r.tips),
          ...methods.map((m) => get((r) => r.paid.get(m) ?? 0)),
        ];
        return out(
          [
            'Date',
            'Orders',
            'Sales (excl. tips)',
            'Tax included',
            'Discounts',
            'Tips',
            ...methods.map((m) => PAYMENT_METHOD_LABEL[m] ?? m),
          ],
          [
            ...rows.map(([d, r]) => line(d, (pick) => round2(pick(r)))),
            ...(rows.length > 1 ? [line('Total', total)] : []),
          ],
        );
      }

      case 'sales-orders': {
        // One row per paid bill, same money columns as Daily sales, so a
        // day's rows add up to that day's line there.
        const orders = await this.prisma.order.findMany({
          where: { branchId, status: 'PAID', billedAt: range },
          orderBy: { billedAt: 'asc' },
          select: {
            billedAt: true,
            orderNumber: true,
            type: true,
            tableId: true,
            deliveryAddress: true,
            guestName: true,
            table: { select: { name: true } },
            customer: { select: { name: true, phone: true } },
            createdBy: { select: { name: true } },
            aggregatorAccount: { select: { name: true } },
            items: {
              where: { status: { not: 'CANCELLED' } },
              select: { quantity: true },
            },
            totalAmount: true,
            tipAmount: true,
            taxAmount: true,
            discountAmount: true,
            payments: { select: { method: true, amount: true } },
          },
        });
        const used = new Set<string>(['CASH', 'CARD', 'UPI']);
        for (const o of orders) for (const p of o.payments) used.add(p.method);
        const methods = PAYMENT_METHOD_ORDER.filter((m) => used.has(m));
        const clock = new Intl.DateTimeFormat('en-IN', {
          timeZone: tz,
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        const sum = {
          items: 0,
          sales: 0,
          tax: 0,
          disc: 0,
          tips: 0,
          paid: new Map<string, number>(),
        };
        const rows: CsvValue[][] = orders.map((o) => {
          const items = o.items.reduce((n, i) => n + i.quantity, 0);
          const sales = Number(o.totalAmount) - Number(o.tipAmount);
          const paid = new Map<string, number>();
          for (const p of o.payments)
            paid.set(p.method, (paid.get(p.method) ?? 0) + Number(p.amount));
          sum.items += items;
          sum.sales += sales;
          sum.tax += Number(o.taxAmount);
          sum.disc += Number(o.discountAmount);
          sum.tips += Number(o.tipAmount);
          for (const [m, a] of paid)
            sum.paid.set(m, (sum.paid.get(m) ?? 0) + a);
          const channel = o.aggregatorAccount?.name ?? salesChannel(o);
          const who =
            o.table?.name ??
            o.customer?.name ??
            o.guestName ??
            o.customer?.phone ??
            '';
          return [
            day.dateOf(o.billedAt!),
            clock.format(o.billedAt!),
            o.orderNumber,
            channel,
            who,
            items,
            round2(sales),
            round2(Number(o.taxAmount)),
            round2(Number(o.discountAmount)),
            round2(Number(o.tipAmount)),
            ...methods.map((m) => round2(paid.get(m) ?? 0)),
            o.createdBy.name,
          ];
        });
        if (rows.length > 1)
          rows.push([
            'Total',
            '',
            `${rows.length} bills`,
            '',
            '',
            sum.items,
            round2(sum.sales),
            round2(sum.tax),
            round2(sum.disc),
            round2(sum.tips),
            ...methods.map((m) => round2(sum.paid.get(m) ?? 0)),
            '',
          ]);
        return out(
          [
            'Date',
            'Time',
            'Bill no.',
            'Type',
            'Table / customer',
            'Items',
            'Sales (excl. tips)',
            'Tax included',
            'Discounts',
            'Tips',
            ...methods.map((m) => PAYMENT_METHOD_LABEL[m] ?? m),
            'Billed by',
          ],
          rows,
        );
      }

      case 'sales-monthly': {
        // One row per month (report days follow the shift timings), split
        // by channel like the aggregator dashboards owners are used to.
        const orders = await this.prisma.order.findMany({
          where: { branchId, status: 'PAID', billedAt: range },
          select: {
            billedAt: true,
            type: true,
            tableId: true,
            deliveryAddress: true,
            totalAmount: true,
            tipAmount: true,
            taxAmount: true,
            discountAmount: true,
          },
        });
        type M = {
          n: number;
          sales: number;
          tax: number;
          disc: number;
          tips: number;
          ch: Record<'Dine-in' | 'Takeaway' | 'Delivery', number>;
        };
        const blank = (): M => ({
          n: 0,
          sales: 0,
          tax: 0,
          disc: 0,
          tips: 0,
          ch: { 'Dine-in': 0, Takeaway: 0, Delivery: 0 },
        });
        const byMonth = new Map<string, M>();
        const total = blank();
        for (const o of orders) {
          const m = day.dateOf(o.billedAt!).slice(0, 7);
          const row = byMonth.get(m) ?? blank();
          const sales = Number(o.totalAmount) - Number(o.tipAmount);
          for (const r of [row, total]) {
            r.n++;
            r.sales += sales;
            r.tax += Number(o.taxAmount);
            r.disc += Number(o.discountAmount);
            r.tips += Number(o.tipAmount);
            r.ch[salesChannel(o)] += sales;
          }
          byMonth.set(m, row);
        }
        const line = (label: string, r: M) => [
          label,
          r.n,
          round2(r.sales),
          r.n ? round2(r.sales / r.n) : 0,
          round2(r.ch['Dine-in']),
          round2(r.ch.Takeaway),
          round2(r.ch.Delivery),
          round2(r.tax),
          round2(r.disc),
          round2(r.tips),
        ];
        const rows = [...byMonth.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([m, r]) =>
            line(`${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`, r),
          );
        if (rows.length > 1) rows.push(line('Total', total));
        return out(
          [
            'Month',
            'Orders',
            'Sales (excl. tips)',
            'Avg order value',
            'Dine-in',
            'Takeaway',
            'Delivery',
            'Tax included',
            'Discounts',
            'Tips',
          ],
          rows,
        );
      }

      case 'sales-by-item':
      case 'popular-items':
      case 'slow-movers': {
        const [items, menu] = await Promise.all([
          this.prisma.orderItem.groupBy({
            by: ['menuItemId', 'nameSnapshot'],
            where: {
              order: { branchId, status: 'PAID', billedAt: range },
              status: { not: 'CANCELLED' },
            },
            _sum: { quantity: true, lineTotal: true },
          }),
          this.prisma.menuItem.findMany({
            where: { branchId, isActive: true },
            select: { id: true, name: true },
          }),
        ]);
        const sold = new Map(items.map((i) => [i.menuItemId, i]));
        let rows: { name: string; qty: number; revenue: number }[] = items.map(
          (i) => ({
            name: i.nameSnapshot,
            qty: i._sum.quantity ?? 0,
            revenue: round2(Number(i._sum.lineTotal ?? 0)),
          }),
        );
        if (key === 'slow-movers') {
          rows = menu.map((m) => ({
            name: m.name,
            qty: sold.get(m.id)?._sum.quantity ?? 0,
            revenue: round2(Number(sold.get(m.id)?._sum.lineTotal ?? 0)),
          }));
          rows.sort((a, b) => a.qty - b.qty || a.name.localeCompare(b.name));
        } else {
          rows.sort((a, b) =>
            key === 'sales-by-item' ? b.revenue - a.revenue : b.qty - a.qty,
          );
        }
        if (key !== 'sales-by-item') rows = rows.slice(0, 25);
        return out(
          ['Item', 'Quantity', 'Revenue'],
          rows.map((r) => [r.name, r.qty, r.revenue]),
        );
      }

      case 'sales-by-category': {
        const lines = await this.prisma.orderItem.findMany({
          where: {
            order: { branchId, status: 'PAID', billedAt: range },
            status: { not: 'CANCELLED' },
          },
          select: {
            quantity: true,
            lineTotal: true,
            menuItem: { select: { category: { select: { name: true } } } },
          },
        });
        const by = new Map<string, { qty: number; revenue: number }>();
        for (const l of lines) {
          const name = l.menuItem.category.name;
          const r = by.get(name) ?? { qty: 0, revenue: 0 };
          r.qty += l.quantity;
          r.revenue += Number(l.lineTotal);
          by.set(name, r);
        }
        return out(
          ['Category', 'Quantity', 'Revenue'],
          [...by.entries()]
            .sort((a, b) => b[1].revenue - a[1].revenue)
            .map(([n, r]) => [n, r.qty, round2(r.revenue)]),
        );
      }

      case 'payment-methods': {
        const g = await this.prisma.payment.groupBy({
          by: ['method'],
          where: { createdAt: range, order: { branchId, status: 'PAID' } },
          _count: { _all: true },
          _sum: { amount: true },
        });
        return out(
          ['Method', 'Payments', 'Amount'],
          g.map((r) => [
            PAYMENT_METHOD_LABEL[r.method] ?? r.method,
            r._count._all,
            round2(Number(r._sum.amount ?? 0)),
          ]),
        );
      }

      case 'food-apps': {
        // Food-app orders entered by hand: what each app kept and should pay.
        const orders = await this.prisma.order.findMany({
          where: {
            branchId,
            status: 'PAID',
            billedAt: range,
            aggregatorAccountId: { not: null },
          },
          select: {
            totalAmount: true,
            tipAmount: true,
            aggCommission: true,
            aggCommissionTax: true,
            aggFee: true,
            aggTaxRetained: true,
            aggExpectedPayout: true,
            aggregatorAccount: { select: { name: true } },
            aggAdjustments: { select: { amount: true } },
          },
        });
        const byApp = new Map<string, number[]>();
        for (const o of orders) {
          const k = o.aggregatorAccount?.name ?? 'Food app';
          const r = byApp.get(k) ?? [0, 0, 0, 0, 0, 0, 0];
          const adj = o.aggAdjustments.reduce(
            (sum, a) => sum + Number(a.amount),
            0,
          );
          const add = [
            1,
            Number(o.totalAmount) - Number(o.tipAmount),
            Number(o.aggTaxRetained ?? 0),
            Number(o.aggCommission ?? 0) + Number(o.aggCommissionTax ?? 0),
            Number(o.aggFee ?? 0),
            Number(o.aggExpectedPayout ?? 0),
            adj,
          ];
          byApp.set(
            k,
            r.map((v, i) => v + add[i]),
          );
        }
        return out(
          [
            'App',
            'Orders',
            'Invoice value',
            'GST paid by app',
            'Commission + GST',
            'Fees',
            'Expected payout',
            'Adjustments',
            'Net payout',
          ],
          [...byApp.entries()].map(([k, r]) => [
            k,
            r[0],
            ...r.slice(1).map(round2),
            round2(r[5] + r[6]),
          ]),
        );
      }

      case 'discounts': {
        const orders = await this.prisma.order.findMany({
          where: {
            branchId,
            status: 'PAID',
            billedAt: range,
            discountAmount: { gt: 0 },
          },
          select: {
            orderNumber: true,
            billedAt: true,
            discountAmount: true,
            couponCode: true,
            promotionName: true,
          },
          orderBy: { billedAt: 'asc' },
        });
        return out(
          ['Order', 'Date', 'Discount', 'Coupon', 'Happy hour'],
          orders.map((o) => [
            o.orderNumber,
            day.dateOf(o.billedAt!),
            round2(Number(o.discountAmount)),
            o.couponCode,
            o.promotionName,
          ]),
        );
      }

      case 'tax': {
        const g = await this.accounting.gstReport(branchId, from, to);
        return out(
          ['Rate %', 'Taxable value', 'Tax', 'Total'],
          [
            ...g.rows.map((r) => [
              r.ratePercent,
              r.taxableValue,
              r.tax,
              r.total,
            ]),
            [
              'Total',
              g.totalTaxable,
              g.totalTax,
              round2(g.totalTaxable + g.totalTax),
            ],
          ],
        );
      }

      // Every hour of the day across the chosen dates: when the money comes
      // in. Hours with no sales between the first and last busy hour show 0,
      // so the shape of the day reads straight down the table.
      case 'sales-by-hour': {
        const orders = await this.prisma.order.findMany({
          where: { branchId, status: 'PAID', billedAt: range },
          select: { createdAt: true, totalAmount: true, tipAmount: true },
        });
        const hours = Array.from({ length: 24 }, () => ({ n: 0, sales: 0 }));
        for (const o of orders) {
          const { minute } = localMinuteAndDay(o.createdAt, tz);
          const h = hours[Math.floor(minute / 60)];
          h.n++;
          h.sales += Number(o.totalAmount) - Number(o.tipAmount);
        }
        const busy = hours.flatMap((h, i) => (h.n ? [i] : []));
        const first = busy[0] ?? 0;
        const last = busy[busy.length - 1] ?? -1;
        const label = (h: number) =>
          `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`;
        return out(
          ['Hour', 'Orders', 'Sales (excl. tips)', 'Avg order'],
          hours
            .map((h, i) => ({ ...h, i }))
            .filter((h) => h.i >= first && h.i <= last)
            .map((h) => [
              label(h.i),
              h.n,
              round2(h.sales),
              h.n ? round2(h.sales / h.n) : 0,
            ]),
        );
      }

      case 'peak-hours': {
        const orders = await this.prisma.order.findMany({
          where: { branchId, status: 'PAID', billedAt: range },
          select: { createdAt: true, totalAmount: true },
        });
        const cell = new Map<string, { n: number; sales: number }>();
        for (const o of orders) {
          const { day, minute } = localMinuteAndDay(o.createdAt, tz);
          const k = `${day}-${Math.floor(minute / 60)}`;
          const c = cell.get(k) ?? { n: 0, sales: 0 };
          c.n++;
          c.sales += Number(o.totalAmount);
          cell.set(k, c);
        }
        const rows = [...cell.entries()]
          .map(([k, c]) => {
            const [d, h] = k.split('-').map(Number);
            return { d, h, ...c };
          })
          .sort((a, b) => b.n - a.n || a.d - b.d || a.h - b.h);
        return out(
          ['Day', 'Hour', 'Orders', 'Sales'],
          rows.map((r) => [
            DAYS[r.d],
            `${String(r.h).padStart(2, '0')}:00`,
            r.n,
            round2(r.sales),
          ]),
        );
      }

      case 'food-cost': {
        const [items, sold] = await Promise.all([
          this.prisma.menuItem.findMany({
            where: { branchId, isActive: true },
            select: {
              id: true,
              name: true,
              price: true,
              recipeLines: {
                select: {
                  quantity: true,
                  ingredient: { select: { costPerUnit: true } },
                },
              },
            },
          }),
          this.prisma.orderItem.groupBy({
            by: ['menuItemId'],
            where: {
              order: { branchId, status: 'PAID', billedAt: range },
              status: { not: 'CANCELLED' },
            },
            _sum: { quantity: true },
          }),
        ]);
        const qty = new Map(
          sold.map((s) => [s.menuItemId, s._sum.quantity ?? 0]),
        );
        const rows = items
          .filter((i) => i.recipeLines.length > 0)
          .map((i) => {
            const cost = i.recipeLines.reduce(
              (s, r) =>
                s + Number(r.quantity) * Number(r.ingredient.costPerUnit),
              0,
            );
            const price = Number(i.price);
            const units = qty.get(i.id) ?? 0;
            return [
              i.name,
              round2(price),
              round2(cost),
              round2(price - cost),
              price > 0 ? round2(((price - cost) / price) * 100) : 0,
              units,
              round2((price - cost) * units),
            ];
          })
          .sort((a, b) => Number(b[6]) - Number(a[6]));
        return out(
          [
            'Item',
            'Price',
            'Recipe cost',
            'Margin',
            'Margin %',
            'Units sold',
            'Total margin',
          ],
          rows,
        );
      }

      case 'customers': {
        const g = await this.prisma.order.groupBy({
          by: ['customerId'],
          where: {
            branchId,
            status: 'PAID',
            billedAt: range,
            customerId: { not: null },
          },
          _count: { _all: true },
          _sum: { totalAmount: true },
          orderBy: { _sum: { totalAmount: 'desc' } },
          take: 50,
        });
        const people = await this.prisma.customer.findMany({
          where: { id: { in: g.map((r) => r.customerId!) } },
          select: { id: true, name: true, phone: true, loyaltyPoints: true },
        });
        const byId = new Map(people.map((p) => [p.id, p]));
        return out(
          ['Customer', 'Phone', 'Orders', 'Spend', 'Loyalty points'],
          g.map((r) => {
            const p = byId.get(r.customerId!);
            return [
              p?.name ?? '(no name)',
              p?.phone,
              r._count._all,
              round2(Number(r._sum.totalAmount ?? 0)),
              p?.loyaltyPoints ?? 0,
            ];
          }),
        );
      }

      case 'retention': {
        const inRange = await this.prisma.order.findMany({
          where: {
            branchId,
            status: 'PAID',
            billedAt: range,
            customerId: { not: null },
          },
          select: { customerId: true, billedAt: true },
        });
        const ids = [...new Set(inRange.map((o) => o.customerId!))];
        const earlier = await this.prisma.order.findMany({
          where: {
            branchId,
            status: 'PAID',
            billedAt: { lt: range.gte },
            customerId: { in: ids },
          },
          select: { customerId: true },
          distinct: ['customerId'],
        });
        const returning = new Set(earlier.map((o) => o.customerId!));
        const byMonth = new Map<string, { n: Set<string>; r: Set<string> }>();
        for (const o of inRange) {
          const m = day.dateOf(o.billedAt!).slice(0, 7);
          const row = byMonth.get(m) ?? {
            n: new Set<string>(),
            r: new Set<string>(),
          };
          (returning.has(o.customerId!) ? row.r : row.n).add(o.customerId!);
          byMonth.set(m, row);
        }
        return out(
          ['Month', 'New customers', 'Returning customers', 'Returning %'],
          [...byMonth.entries()].sort().map(([m, r]) => {
            const total = r.n.size + r.r.size;
            return [
              m,
              r.n.size,
              r.r.size,
              total ? round2((r.r.size / total) * 100) : 0,
            ];
          }),
        );
      }

      case 'removed-items': {
        // Dishes taken off or lowered on bills, approvals (₹0 bills, big
        // discounts) and paid bills changed by the owner - from the audit log.
        const ACTIONS: Record<string, string> = {
          'order.item_removed': 'Removed',
          'order.item_changed': 'Reduced',
          'order.bill_approved': 'Bill approved',
          'order.payment_changed': 'Payment changed',
          'order.reopened': 'Paid bill reopened',
        };
        const logs = await this.prisma.auditLog.findMany({
          where: {
            action: { in: Object.keys(ACTIONS) },
            entity: 'Order',
            createdAt: range,
          },
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
          take: 5000,
        });
        const mine = new Set(
          (
            await this.prisma.order.findMany({
              where: {
                branchId,
                id: {
                  in: [
                    ...new Set(logs.map((l) => l.entityId).filter(Boolean)),
                  ] as string[],
                },
              },
              select: { id: true },
            })
          ).map((o) => o.id),
        );
        const clock = new Intl.DateTimeFormat('en-GB', {
          timeZone: tz,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        const rows: CsvValue[][] = [];
        for (const l of logs) {
          if (!l.entityId || !mine.has(l.entityId)) continue;
          const m = (l.metadata ?? {}) as Record<string, unknown>;
          const str = (v: unknown) => (typeof v === 'string' ? v : '');
          const num = (v: unknown) => (v == null ? null : Number(v));
          let what = str(m.item);
          let qty: CsvValue = null;
          let amount: CsvValue = null;
          if (l.action === 'order.item_removed') {
            qty = num(m.quantity);
            amount = num(m.amount ?? m.lineTotal);
          } else if (l.action === 'order.item_changed') {
            qty = `${num(m.from)} → ${num(m.to)}`;
            amount = num(m.amount);
          } else if (l.action === 'order.bill_approved') {
            what = Array.isArray(m.needs) ? m.needs.join('; ') : '';
            amount = num(m.discount);
          } else if (l.action === 'order.payment_changed') {
            const fmt = (v: unknown) =>
              Array.isArray(v)
                ? v
                    .map(
                      (p: { method?: string; amount?: number }) =>
                        `${PAYMENT_METHOD_LABEL[p.method ?? ''] ?? p.method} ${Number(p.amount).toFixed(2)}`,
                    )
                    .join(' + ')
                : '';
            what = `${fmt(m.from)} → ${fmt(m.to)}`;
          } else if (l.action === 'order.reopened') {
            amount = num(m.total);
          }
          rows.push([
            `${day.dateOf(l.createdAt)} ${clock.format(l.createdAt)}`,
            str(m.orderNumber),
            ACTIONS[l.action],
            what,
            qty,
            amount == null ? null : round2(Number(amount)),
            l.user?.name ?? '',
            str(m.approvedBy),
            m.afterKot === true ? 'Yes' : m.afterKot === false ? 'No' : '',
            str(m.reason),
          ]);
        }
        return out(
          [
            'Time',
            'Bill',
            'What',
            'Item / detail',
            'Qty',
            'Amount',
            'By',
            'Approved by',
            'After KOT',
            'Reason',
          ],
          rows,
        );
      }

      case 'staff-sales': {
        const g = await this.prisma.order.groupBy({
          by: ['createdById'],
          where: { branchId, status: 'PAID', billedAt: range },
          _count: { _all: true },
          _sum: { totalAmount: true, tipAmount: true },
        });
        const users = await this.prisma.user.findMany({
          where: { id: { in: g.map((r) => r.createdById) } },
          select: { id: true, name: true },
        });
        const names = new Map(users.map((u) => [u.id, u.name]));
        return out(
          ['Staff', 'Orders', 'Sales', 'Tips'],
          g
            .sort(
              (a, b) =>
                Number(b._sum.totalAmount ?? 0) -
                Number(a._sum.totalAmount ?? 0),
            )
            .map((r) => [
              names.get(r.createdById) ?? 'Unknown',
              r._count._all,
              round2(Number(r._sum.totalAmount ?? 0)),
              round2(Number(r._sum.tipAmount ?? 0)),
            ]),
        );
      }

      case 'table-turnover': {
        const orders = await this.prisma.order.findMany({
          where: {
            branchId,
            status: 'PAID',
            billedAt: range,
            tableId: { not: null },
          },
          select: {
            createdAt: true,
            billedAt: true,
            table: { select: { number: true, name: true } },
          },
        });
        const by = new Map<string, { n: number; mins: number }>();
        for (const o of orders) {
          const name = o.table?.name ?? `Table ${o.table?.number}`;
          const r = by.get(name) ?? { n: 0, mins: 0 };
          r.n++;
          r.mins += (o.billedAt!.getTime() - o.createdAt.getTime()) / 60_000;
          by.set(name, r);
        }
        return out(
          ['Table', 'Orders', 'Avg minutes per order'],
          [...by.entries()]
            .sort((a, b) => b[1].n - a[1].n)
            .map(([n, r]) => [n, r.n, round2(r.mins / r.n)]),
        );
      }

      case 'reservations': {
        const g = await this.prisma.reservation.groupBy({
          by: ['status'],
          where: { branchId, reservedAt: range },
          _count: { _all: true },
          _sum: { guestCount: true },
        });
        return out(
          ['Status', 'Reservations', 'Guests'],
          g.map((r) => [r.status, r._count._all, r._sum.guestCount ?? 0]),
        );
      }

      case 'delivery': {
        const orders = await this.prisma.order.findMany({
          where: {
            branchId,
            type: 'DELIVERY',
            createdAt: range,
            deliveryStatus: { not: null },
          },
          select: {
            deliveryStatus: true,
            deliveryFee: true,
            createdAt: true,
            deliveredAt: true,
          },
        });
        const by = new Map<
          string,
          { n: number; fee: number; mins: number; timed: number }
        >();
        for (const o of orders) {
          const k = o.deliveryStatus!;
          const r = by.get(k) ?? { n: 0, fee: 0, mins: 0, timed: 0 };
          r.n++;
          r.fee += Number(o.deliveryFee);
          if (o.deliveredAt) {
            r.mins +=
              (o.deliveredAt.getTime() - o.createdAt.getTime()) / 60_000;
            r.timed++;
          }
          by.set(k, r);
        }
        return out(
          ['Status', 'Orders', 'Delivery fees', 'Avg minutes to deliver'],
          [...by.entries()].map(([k, r]) => [
            k,
            r.n,
            round2(r.fee),
            r.timed ? round2(r.mins / r.timed) : null,
          ]),
        );
      }

      case 'waste': {
        const logs = await this.prisma.wasteLog.findMany({
          where: { branchId, createdAt: range },
          select: { reason: true, quantity: true, unitCostAtWaste: true },
        });
        const by = new Map<string, { n: number; cost: number }>();
        for (const l of logs) {
          const r = by.get(l.reason) ?? { n: 0, cost: 0 };
          r.n++;
          r.cost += Number(l.quantity) * Number(l.unitCostAtWaste);
          by.set(l.reason, r);
        }
        return out(
          ['Reason', 'Entries', 'Cost'],
          [...by.entries()]
            .sort((a, b) => b[1].cost - a[1].cost)
            .map(([k, r]) => [k, r.n, round2(r.cost)]),
        );
      }

      default: {
        // inventory-valuation (a point-in-time report; the range is ignored)
        const ing = await this.prisma.ingredient.findMany({
          where: { branchId },
          select: {
            name: true,
            unit: true,
            currentStock: true,
            costPerUnit: true,
          },
          orderBy: { name: 'asc' },
        });
        const rows = ing.map((i) => [
          i.name,
          i.unit,
          Number(i.currentStock),
          round2(Number(i.costPerUnit)),
          round2(Number(i.currentStock) * Number(i.costPerUnit)),
        ]);
        return out(
          ['Ingredient', 'Unit', 'In stock', 'Cost per unit', 'Value'],
          [
            ...rows,
            [
              'Total',
              '',
              '',
              '',
              round2(rows.reduce((s, r) => s + Number(r[4]), 0)),
            ],
          ],
        );
      }
    }
  }
}
