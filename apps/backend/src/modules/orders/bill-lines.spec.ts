import { mergeBillLines } from './bill-lines';

const line = (over: Partial<Parameters<typeof mergeBillLines>[0][0]> = {}) => ({
  nameSnapshot: 'Veg Kolhapuri',
  quantity: 2,
  unitPriceSnapshot: 160,
  lineTotal: 320,
  taxRateSnapshot: 5,
  modifiers: [] as { nameSnapshot: string; priceAdjSnapshot: number }[],
  ...over,
});

describe('mergeBillLines', () => {
  it('adds up the same dish ordered in two rounds', () => {
    const out = mergeBillLines([
      line(),
      line({
        nameSnapshot: 'Naan',
        quantity: 3,
        unitPriceSnapshot: 40,
        lineTotal: 120,
      }),
      line(),
    ]);
    expect(out.map((l) => [l.nameSnapshot, l.quantity, l.lineTotal])).toEqual([
      ['Veg Kolhapuri', 4, 640],
      ['Naan', 3, 120],
    ]);
  });

  it('keeps lines with different add-ons, prices or tax apart', () => {
    const out = mergeBillLines([
      line(),
      line({
        modifiers: [{ nameSnapshot: 'Extra butter', priceAdjSnapshot: 20 }],
      }),
      line({ unitPriceSnapshot: 150, lineTotal: 300 }),
      line({ taxRateSnapshot: 12 }),
    ]);
    expect(out).toHaveLength(4);
  });

  it('does not change the lines it was given', () => {
    const a = line();
    mergeBillLines([a, line()]);
    expect(a.quantity).toBe(2);
  });
});
