import {
  dishCost,
  ingredientCost,
  parseCostQty,
} from '@nodedr-restaurant/types';
import { align, extractFromHtml, mapLegacyDish } from './sop-import';

const ctx = {
  categoryId: (k: string) => (k === 'dips-chips' ? 'cat1' : null),
  photo: (p: string) =>
    p.startsWith('data:image') ? '/api/uploads/a.jpg' : null,
};

const hummus = {
  id: 'hummus',
  name: 'Roasted Garlic Hummus',
  categoryId: 'dips-chips',
  price: 255,
  dietTags: ['jain'],
  menuDescription: 'Creamy chickpea dip',
  servingFormat: 'Served in a 200g glass jar',
  ingredients: [
    {
      id: 'chick',
      name: 'Boiled chickpeas',
      name_hi: 'उबले चने',
      qty: '250 g',
    },
    { id: 'garlic', name: 'Garlic cloves', name_hi: 'लहसुन', qty: '10 (25 g)' },
    { id: 'salt', name: 'Salt', name_hi: 'नमक', qty: 'to taste' },
  ],
  jainIngredients: [
    {
      id: 'chick',
      name: 'Boiled chickpeas',
      name_hi: 'उबले चने',
      qty: '250 g',
    },
    { id: 'salt', name: 'Salt', name_hi: 'नमक', qty: 'to taste' },
    { id: 'hing', name: 'Hing', name_hi: 'हींग', qty: 'a pinch' },
  ],
  steps: ['Measure everything with garlic.', 'Blend smooth.', 'Fill the jar.'],
  steps_hi: ['लहसुन के साथ नापें।', 'स्मूद ब्लेंड करें।', 'जार भरें।'],
  jainSteps: [
    'Measure everything — no garlic.',
    'Blend smooth.',
    'Fill the jar.',
  ],
  plating: '',
  packing: 'Seal tight',
  allergen: 'Sesame',
  accompaniments: [
    {
      id: 'a',
      name: 'Pita',
      name_hi: 'पिटा',
      details: 'Two pieces',
      images: [],
    },
  ],
  packaging: [
    {
      id: 'p',
      name: 'Glass jar',
      details: '200 ml',
      images: ['data:image/jpeg;base64,/9j/'],
    },
  ],
  _seedImages: [{ id: 'x', dataUrl: 'data:image/jpeg;base64,/9j/' }],
};

describe('Kitchen SOP import', () => {
  it('lines up the Regular and Jain versions into one dish', () => {
    const s = mapLegacyDish(hummus, ctx);
    expect(s.title).toEqual({ en: 'Roasted Garlic Hummus' });
    expect(s.categoryId).toBe('cat1');
    expect(s.menuPrice).toBe(255);
    expect(s.variants).toEqual(['JAIN']);
    const ing = s.ingredients.map((i) => [
      i.name.en,
      i.variants?.JAIN?.omit ?? false,
      i.only ?? [],
    ]);
    expect(ing).toEqual([
      ['Boiled chickpeas', false, []],
      ['Garlic cloves', true, []],
      ['Salt', false, []],
      ['Hing', false, ['JAIN']],
    ]);
    // Shared steps stay shared; the first step differs per version.
    expect(
      s.steps.map((x) => [x.text.en, !!x.variants?.JAIN?.omit, x.only ?? []]),
    ).toEqual([
      ['Measure everything with garlic.', true, []],
      ['Measure everything — no garlic.', false, ['JAIN']],
      ['Blend smooth.', false, []],
      ['Fill the jar.', false, []],
    ]);
    expect(s.steps[0].text.hi).toBe('लहसुन के साथ नापें।');
    expect(s.ingredients[1]).toMatchObject({ costQty: 25, costUnit: 'g' });
    expect(s.photos).toEqual(['/api/uploads/a.jpg']);
    expect(s.packaging[0].photos).toEqual(['/api/uploads/a.jpg']);
    expect(s.packingNotes).toEqual({ en: 'Seal tight' });
    expect(s.allergenNotes).toEqual({ en: 'Sesame' });
  });

  it('reads dishes and sections from the HTML without running it', () => {
    const html = `<script>\nconst DEFAULT_CATEGORIES = [\n  {id:'dips-chips', name:'Dips & Chips', name_hi:'डिप्स', code:'D&C'},\n];\nconst MENU_SEED = ${JSON.stringify([hummus])};\nalert('never runs')\n</script>`;
    const r = extractFromHtml(html);
    expect(r.categories).toEqual([
      { id: 'dips-chips', name: 'Dips & Chips', name_hi: 'डिप्स', code: 'D&C' },
    ]);
    expect(r.dishes).toHaveLength(1);
    expect(() => extractFromHtml('<html>nothing</html>')).toThrow(
      /no dish data/,
    );
  });

  it('aligns lists keeping the common order', () => {
    expect(align(['a', 'b', 'c'], ['a', 'x', 'c'], (s) => s)).toEqual([
      { a: 'a', b: 'a' },
      { a: 'b' },
      { b: 'x' },
      { a: 'c', b: 'c' },
    ]);
  });
});

describe('food costing', () => {
  it('reads exact amounts from quantity text', () => {
    expect(parseCostQty('2 Tbsp (30 g)')).toEqual({ qty: 30, unit: 'g' });
    expect(parseCostQty('1.5 kg')).toEqual({ qty: 1.5, unit: 'kg' });
    expect(parseCostQty('to taste')).toBeNull();
  });

  it('costs an ingredient per kg / litre / piece, with waste', () => {
    expect(ingredientCost({ qty: '50 g', rate: 80 })).toBe(4); // the carrot example
    expect(ingredientCost({ costQty: 200, costUnit: 'ml', rate: 150 })).toBe(
      30,
    );
    expect(ingredientCost({ costQty: 2, costUnit: 'pc', rate: 7.5 })).toBe(15);
    expect(ingredientCost({ qty: '50 g', rate: 80, wastePct: 20 })).toBe(5);
    expect(ingredientCost({ qty: 'a pinch', rate: 300 })).toBeNull();
  });

  it('adds up the cost to make per variant', () => {
    const dish = {
      ingredients: [
        { qty: '100 g', rate: 400 }, // 40
        { qty: '50 g', rate: 200, variants: { JAIN: { omit: true } } }, // 10, not in Jain
        { qty: '20 g', rate: 500, only: ['JAIN'] }, // 10, Jain only
        { qty: 'to taste', rate: 20 },
      ],
      accompaniments: [{ cost: 6 }],
      packaging: [{ cost: 12 }, { cost: 3 }],
      costExtras: [{ label: 'Gas', amount: 4 }],
    };
    expect(dishCost(dish)).toMatchObject({
      ingredients: 50,
      accompaniments: 6,
      packaging: 15,
      extras: 4,
      total: 75,
      priced: 2,
      missing: 1,
    });
    expect(dishCost(dish, 'JAIN').total).toBe(75);
    expect(dishCost(dish, 'JAIN').ingredients).toBe(50);
  });
});
