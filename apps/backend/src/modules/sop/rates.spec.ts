import { RatesService, scanIngredients } from './rates.service';

const dish = (
  id: string,
  title: string,
  ingredients: Record<string, unknown>[],
) => ({ id, title: { en: title }, ingredients });

describe('rate book', () => {
  it('finds each ingredient’s common rate, spread, unit basis and dishes', () => {
    const out = scanIngredients([
      dish('a', 'Bowl A', [
        { name: { en: 'Carrot' }, qty: '50 g', rate: 80 },
        { name: { en: 'Milk' }, qty: '200 ml', rate: 60 },
      ]),
      dish('b', 'Bowl B', [
        { name: { en: ' carrot ' }, qty: '30 g', rate: 80 },
      ]),
      dish('c', 'Bowl C', [{ name: { en: 'Carrot' }, qty: '20 g', rate: 90 }]),
      dish('d', 'Bowl D', [{ name: { en: 'Egg' }, qty: '2', rate: null }]),
    ]);
    const carrot = out.find((i) => i.key === 'carrot')!;
    expect(carrot).toMatchObject({ basis: 'kg', rate: 80, min: 80, max: 90 });
    expect(carrot.dishes.map((d) => d.id)).toEqual(['a', 'b', 'c']);
    expect(out.find((i) => i.key === 'milk')).toMatchObject({
      basis: 'L',
      rate: 60,
    });
    expect(out.find((i) => i.key === 'egg')).toMatchObject({
      basis: 'pc',
      rate: null,
    });
  });

  it('keeps a per-piece line out of a per-kg ingredient’s rate', () => {
    const out = scanIngredients([
      dish('a', 'Bowl A', [
        { name: { en: 'Falafel' }, qty: '100 g', rate: 300 },
      ]),
      dish('b', 'Bowl B', [
        { name: { en: 'Falafel' }, qty: '80 g', rate: 300 },
      ]),
      dish('c', 'Platter', [
        { name: { en: 'Falafel' }, qty: '6 pc', rate: 12 },
      ]),
    ]);
    const f = out.find((i) => i.key === 'falafel')!;
    expect(f).toMatchObject({ basis: 'kg', rate: 300, min: 300, max: 300 });
    expect(f.otherUnit).toEqual([{ id: 'c', title: 'Platter' }]);
  });

  function fakePrisma(
    dishes: ReturnType<typeof dish>[],
    book: {
      nameKey: string;
      rate: number | null;
      basis: string;
      name: string;
    }[],
  ) {
    const changes: Record<string, unknown>[] = [];
    return {
      changes,
      prisma: {
        sop: { findMany: jest.fn(() => Promise.resolve(dishes)) },
        ingredientRate: {
          findMany: jest.fn(() =>
            Promise.resolve(
              book.map((b, i) => ({
                id: `r${i}`,
                vendor: { name: 'Sai Veg' },
                ...b,
              })),
            ),
          ),
          create: jest.fn(() => Promise.resolve({})),
          update: jest.fn(() => Promise.resolve({})),
        },
        ingredientRateChange: {
          create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
            changes.push(data);
            return Promise.resolve(data);
          }),
        },
      },
    };
  }

  it('logs a dated change only when a rate actually moved, with the supplier', async () => {
    const { prisma, changes } = fakePrisma(
      [
        dish('a', 'Bowl A', [
          { name: { en: 'Carrot' }, qty: '50 g', rate: 95 },
          { name: { en: 'Milk' }, qty: '200 ml', rate: 60 },
        ]),
      ],
      [
        { nameKey: 'carrot', rate: 80, basis: 'kg', name: 'Carrot' },
        { nameKey: 'milk', rate: 60, basis: 'L', name: 'Milk' },
      ],
    );
    const res = await new RatesService(prisma as never).record(
      'r1',
      'DISH',
      'Chef Ravi',
    );
    expect(res.changed).toBe(1);
    expect(changes[0]).toMatchObject({
      nameKey: 'carrot',
      rate: 95,
      source: 'DISH',
      vendorName: 'Sai Veg',
      byName: 'Chef Ravi',
    });
  });

  it('on open, a first rate is a baseline and a missed edit is a dish change', async () => {
    const { prisma, changes } = fakePrisma(
      [
        dish('a', 'Bowl A', [
          { name: { en: 'Carrot' }, qty: '50 g', rate: 95 },
          { name: { en: 'Paneer' }, qty: '100 g', rate: 400 },
        ]),
      ],
      [{ nameKey: 'carrot', rate: 80, basis: 'kg', name: 'Carrot' }],
    );
    await new RatesService(prisma as never).record('r1', 'RECONCILE', null);
    expect(changes.find((c) => c.nameKey === 'paneer')?.source).toBe(
      'FIRST_SEEN',
    );
    expect(changes.find((c) => c.nameKey === 'carrot')?.source).toBe('DISH');
  });
});
