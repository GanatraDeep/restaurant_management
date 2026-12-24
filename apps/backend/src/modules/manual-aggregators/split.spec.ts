import { splitBill, withAppPrice } from './split';

const terms = {
  commissionPct: 25,
  gstOnCommission: true,
  fixedFee: 0,
  gstByAggregator: true,
};

describe('food app split', () => {
  it('commission on the food value; app keeps the GST under 9(5)', () => {
    // ₹525 bill with 5% GST inside = ₹500 food + ₹25 GST.
    const s = splitBill({ totalAmount: 525, taxAmount: 25 }, terms);
    expect(s).toEqual({
      invoice: 525,
      taxRetained: 25,
      commission: 125,
      commissionTax: 22.5,
      fee: 0,
      expectedPayout: 352.5,
    });
  });

  it('restaurant keeps the GST when it pays it itself; fixed fee comes off', () => {
    const s = splitBill(
      { totalAmount: 525, taxAmount: 25 },
      {
        ...terms,
        gstByAggregator: false,
        gstOnCommission: false,
        fixedFee: 10,
      },
    );
    expect(s.taxRetained).toBe(0);
    expect(s.commissionTax).toBe(0);
    expect(s.expectedPayout).toBe(525 - 125 - 10);
  });

  it('a tip is not part of the invoice', () => {
    const s = splitBill(
      { totalAmount: 110, taxAmount: 0, tipAmount: 10 },
      { ...terms, commissionPct: 10 },
    );
    expect(s.invoice).toBe(100);
    expect(s.commission).toBe(10);
  });

  it('app price moves half portions and kinds by the same ratio', () => {
    const item = {
      price: '200',
      halfPrice: '120',
      variants: [{ name: 'Butter', price: 250 }],
    };
    const p = withAppPrice(item, 240);
    expect(p.price).toBe(240);
    expect(p.halfPrice).toBe(144);
    expect(p.variants).toEqual([{ name: 'Butter', price: 300 }]);
    expect(withAppPrice(item, null)).toBe(item);
  });
});
