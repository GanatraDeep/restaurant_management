import { salesChannel } from './reports.service';

describe('salesChannel (monthly sales split)', () => {
  const o = (
    type: string,
    tableId: string | null = null,
    deliveryAddress: string | null = null,
  ) => ({
    type,
    tableId,
    deliveryAddress,
  });

  it('table orders are dine-in, whether from the POS or the table QR', () => {
    expect(salesChannel(o('DINE_IN', 't1'))).toBe('Dine-in');
    expect(salesChannel(o('QR_ORDER', 't1'))).toBe('Dine-in');
  });

  it('counter, kiosk and takeaway-QR orders are takeaway', () => {
    expect(salesChannel(o('TAKEAWAY'))).toBe('Takeaway');
    expect(salesChannel(o('KIOSK'))).toBe('Takeaway');
    expect(salesChannel(o('QR_ORDER'))).toBe('Takeaway');
  });

  it('delivery, or anything with a delivery address, is delivery', () => {
    expect(salesChannel(o('DELIVERY'))).toBe('Delivery');
    expect(salesChannel(o('PHONE', null, '12 Ring Road'))).toBe('Delivery');
  });
});
