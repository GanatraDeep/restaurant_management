import {
  guessVeg,
  normName,
  planLinks,
  usualTax,
  NO_SECTION,
} from './menu-link';

const dish = (
  id: string,
  name: string,
  menuPrice: number | null,
  extra: Partial<{ names: string[]; categoryName: string | null }> = {},
) => ({
  id,
  name,
  names: extra.names ?? [name],
  menuPrice,
  cost: 50,
  categoryName:
    'categoryName' in extra ? (extra.categoryName ?? null) : 'Mains',
});

describe('menu link', () => {
  it('matches names ignoring case, spaces and punctuation', () => {
    expect(normName('  Paneer   Tikka! ')).toBe('paneer tikka');
    expect(normName('Mac & Cheese')).toBe(normName('mac and cheese'));
  });

  it('guesses veg from the name', () => {
    expect(guessVeg('Paneer Butter Masala')).toBe(true);
    expect(guessVeg('Butter Chicken')).toBe(false);
    expect(guessVeg('Egg Fried Rice')).toBe(false);
    expect(guessVeg('Eggplant Parmesan')).toBe(true);
  });

  it('links a dish to the same-named item, once', () => {
    const steps = planLinks(
      [dish('d1', 'Paneer Tikka', 320), dish('d2', 'paneer tikka', 300)],
      [{ id: 'i1', name: 'PANEER TIKKA', price: 300, sopId: null }],
      false,
    );
    expect(steps).toEqual([
      { kind: 'link', dishId: 'd1', itemId: 'i1', itemName: 'PANEER TIKKA' },
    ]);
  });

  it('matches on any language of the title', () => {
    const steps = planLinks(
      [dish('d1', 'Dal Fry', 200, { names: ['Dal Fry', 'दाल फ्राई'] })],
      [{ id: 'i1', name: 'दाल फ्राई', price: 180, sopId: null }],
      false,
    );
    expect(steps[0]).toMatchObject({ kind: 'link', itemId: 'i1' });
  });

  it('a linked item follows the dish price; an equal price is left alone', () => {
    const steps = planLinks(
      [dish('d1', 'Dal', 220), dish('d2', 'Rice', 150)],
      [
        { id: 'i1', name: 'Dal Tadka', price: 200, sopId: 'd1' },
        { id: 'i2', name: 'Rice', price: 150, sopId: 'd2' },
      ],
      true,
    );
    expect(steps).toEqual([
      { kind: 'price', dishId: 'd1', itemId: 'i1', from: 200, to: 220 },
    ]);
  });

  it('adds the rest only when asked, and skips dishes without a price', () => {
    const dishes = [
      dish('d1', 'Chicken Biryani', 380, { categoryName: null }),
      dish('d2', 'Raita', null),
    ];
    expect(planLinks(dishes, [], false)).toEqual([]);
    expect(planLinks(dishes, [], true)).toEqual([
      {
        kind: 'add',
        dishId: 'd1',
        price: 380,
        isVeg: false,
        category: NO_SECTION,
      },
      { kind: 'noPrice', dishId: 'd2' },
    ]);
  });

  it('new items take the tax most items use', () => {
    expect(usualTax([5, 5, 18])).toBe(5);
    expect(usualTax([])).toBe(5);
  });
});
