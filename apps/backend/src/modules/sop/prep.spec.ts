import { prepCosts, prepLineRate } from '@nodedr-restaurant/types';
import { RatesService } from './rates.service';

const ing = (en: string, qty: string, rate?: number, prepId?: string) => ({
  name: { en },
  qty,
  rate,
  prepId,
});

// The client's sheet: refried beans, one batch of 1.8 kg = 22 portions.
const beans = {
  id: 'beans',
  isPrep: true,
  batchQty: 1800,
  batchUnit: 'g',
  batchPortions: 22,
  ingredients: [
    ing('Boiled rajma', '1000 g', 190),
    ing('Sunflower oil', '100 ml', 186.67),
    ing('Tomato puree', '400 g', 109.09),
  ],
};

describe('prep recipes (misos)', () => {
  it('costs a batch per kg and per portion', () => {
    const c = prepCosts([beans]).get('beans')!;
    // 190 + 18.67 + 43.64
    expect(c.batch).toBe(252.31);
    expect(c).toMatchObject({ unitBasis: 'kg', perUnit: 140.17 });
    expect(c.perPortion).toBe(11.47);
  });

  it('gives a dish line the rate that matches its unit', () => {
    const c = prepCosts([beans]).get('beans')!;
    expect(prepLineRate(ing('Refried beans', '80 g'), c)).toBe(140.17);
    expect(prepLineRate(ing('Refried beans', '1 portion'), c)).toBe(11.47);
    // A batch in kg can't cost a line in litres.
    expect(prepLineRate(ing('Refried beans', '50 ml'), c)).toBeNull();
  });

  it('follows a prep used inside a prep, and cuts a loop', () => {
    const sauce = {
      id: 'sauce',
      isPrep: true,
      batchQty: 1,
      batchUnit: 'kg',
      ingredients: [
        ing('Refried beans', '500 g', undefined, 'beans'),
        ing('Chilli', '500 g', 100),
      ],
    };
    const a = {
      id: 'a',
      isPrep: true,
      batchQty: 1,
      batchUnit: 'kg',
      ingredients: [ing('B', '1 kg', 0, 'b'), ing('Salt', '1 kg', 10)],
    };
    const b = {
      id: 'b',
      isPrep: true,
      batchQty: 1,
      batchUnit: 'kg',
      ingredients: [ing('A', '1 kg', 0, 'a')],
    };
    const costs = prepCosts([beans, sauce, a, b]);
    // 0.5 kg × 140.17 (70.08) + 0.5 kg × 100
    expect(costs.get('sauce')!.perUnit).toBe(120.08);
    // a → b → a: the loop is cut, so b's only line is left unpriced.
    expect(costs.get('a')!.batch).toBe(10);
    expect(costs.get('b')!).toMatchObject({ batch: null, missing: 1 });
  });

  it('writes prep rates into the dishes that use them', async () => {
    const dish = {
      id: 'sizzler',
      isPrep: false,
      ingredients: [
        ing('Refried beans', '80 g', 5, 'beans'),
        ing('Cabbage', '20 g', 50),
      ],
    };
    const updates: { id: string; ingredients: { rate?: number | null }[] }[] =
      [];
    const prisma = {
      sop: {
        findMany: jest.fn(() => Promise.resolve([beans, dish])),
        update: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: { ingredients: { rate?: number | null }[] };
          }) => {
            updates.push({ id: where.id, ingredients: data.ingredients });
            return Promise.resolve({});
          },
        ),
      },
    };
    const svc = new RatesService(prisma as never);
    expect(await svc.syncPreps('r1')).toBe(1);
    expect(updates[0].id).toBe('sizzler');
    expect(updates[0].ingredients[0].rate).toBe(140.17);
    expect(updates[0].ingredients[1].rate).toBe(50);
  });
});
