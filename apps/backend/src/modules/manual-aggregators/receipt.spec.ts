import { buildReceiptHtml } from '../orders/receipt.html';
import { buildReceiptEscPosJob } from '../orders/escpos-receipt';

const base = {
  restaurantName: 'Cafe',
  currency: 'INR',
  branch: {
    name: 'Main',
    address: null,
    phone: null,
    gstNumber: '24ABCDE1234F1Z5',
    taxRegime: 'INDIA_GST' as const,
    taxMode: 'INCLUSIVE' as const,
    taxLabel: null,
    taxId: null,
  },
};
const order = (hidePrices: boolean) => ({
  app: { name: 'Zomato', ref: '7781', hidePrices, gstByApp: true },
  orderNumber: '20261223-0001',
  type: 'TAKEAWAY',
  createdAt: new Date('2026-12-23T10:00:00Z'),
  table: null,
  customer: null,
  subtotal: 525,
  discountAmount: 0,
  taxAmount: 25,
  tipAmount: 0,
  loyaltyPointsRedeemed: 0,
  loyaltyDiscountAmount: 0,
  totalAmount: 525,
  items: [
    {
      nameSnapshot: 'Paneer Tikka',
      quantity: 2,
      unitPriceSnapshot: 262.5,
      lineTotal: 525,
      taxRateSnapshot: 5,
      modifiers: [],
    },
  ],
  payments: [{ method: 'AGGREGATOR', amount: 525 }],
});

describe('food-app bills', () => {
  it('names the app and its order id, and says who pays the GST', () => {
    const html = buildReceiptHtml({ ...base, order: order(false) });
    expect(html).toContain('Zomato #7781');
    expect(html).toContain('Paid via Zomato');
    expect(html).toContain('paid by Zomato (section 9(5)');
    expect(html).toContain('525.00');
  });

  it('packing slip: items and quantities, no money', () => {
    const html = buildReceiptHtml({ ...base, order: order(true) });
    expect(html).toContain('PACKING SLIP');
    expect(html).toContain('Paneer Tikka');
    expect(html).not.toContain('525');
    expect(html).not.toContain('Grand Total');
    const text = buildReceiptEscPosJob({
      ...base,
      order: order(true),
    }).buffer.toString('latin1');
    expect(text).toContain('Zomato #7781');
    expect(text).not.toContain('525');
  });
});
