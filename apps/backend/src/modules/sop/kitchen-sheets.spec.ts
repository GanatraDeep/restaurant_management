import ExcelJS from 'exceljs';
import {
  buildKitchenWorkbook,
  choice,
  parseDate,
  readKitchenRows,
  readKitchenWorkbook,
  SHEET_IDS,
  VENDOR_CATS,
  yesNo,
} from './kitchen-sheets';
import { exampleRows, mergeText, stable } from './kitchen-sheets.service';

describe('kitchen sheets — small readers', () => {
  it('reads dates written the Indian way, ISO, and as Excel day numbers', () => {
    expect(parseDate('31-03-2027')).toBe('2027-03-31');
    expect(parseDate('31/3/27')).toBe('2027-03-31');
    expect(parseDate('2027-03-31')).toBe('2027-03-31');
    expect(parseDate('46477')).toBe('2027-03-31');
    expect(parseDate('')).toBeUndefined();
    expect(parseDate('31-02-2027')).toBeNull();
    expect(parseDate('soon')).toBeNull();
  });

  it('matches choices by label or key, loosely', () => {
    expect(choice(VENDOR_CATS, 'vegetables & fruits')).toBe('VEGETABLES');
    expect(choice(VENDOR_CATS, 'PEST_CONTROL')).toBe('PEST_CONTROL');
    expect(choice(VENDOR_CATS, 'Pest-control')).toBe('PEST_CONTROL');
    expect(choice(VENDOR_CATS, '')).toBeUndefined();
    expect(choice(VENDOR_CATS, 'Bakery')).toBeNull();
    expect(yesNo('Y')).toBe(true);
    expect(yesNo('नहीं')).toBe(false);
    expect(yesNo('maybe')).toBeNull();
  });

  it('keeps old translations when the English line is the same', () => {
    expect(
      mergeText({ en: 'Paneer', hi: 'पनीर', gu: 'પનીર' }, { en: 'paneer ' }),
    ).toEqual({
      en: 'paneer ',
      hi: 'पनीर',
      gu: 'પનીર',
    });
    expect(mergeText({ en: 'Paneer', hi: 'पनीर' }, { en: 'Tofu' })).toEqual({
      en: 'Tofu',
    });
    expect(stable({ b: 1, a: { d: undefined, c: 2 } })).toBe(
      stable({ a: { c: 2 }, b: 1 }),
    );
  });
});

describe('kitchen sheets — rows to content', () => {
  const row = (n: number, r: Record<string, string>) =>
    ({ _row: String(n), ...r }) as never;

  it('groups ingredients and steps by dish, with Jain lines', () => {
    const { data, errors } = readKitchenRows({
      dishes: [row(2, { name: 'Paneer Tikka', price: '₹ 249', jain: 'Yes' })],
      ingredients: [
        row(2, {
          dish: 'Paneer tikka',
          name: 'Paneer',
          qty: '200 g',
          rate: '360',
        }),
        row(3, { dish: 'Paneer Tikka', name: 'Onion', for: 'Regular only' }),
        row(4, { dish: 'Paneer Tikka', name: 'Hing', for: 'jain' }),
        row(5, { dish: 'Paneer Tikka', name: 'Salt', for: 'sometimes' }),
      ],
      steps: [
        row(2, {
          dish: 'Paneer Tikka',
          text: 'Grill',
          minutes: '8',
          critical: 'yes',
        }),
      ],
    });
    expect(data.dishes.get('paneer tikka')).toMatchObject({
      menuPrice: 249,
      jain: true,
    });
    expect(
      data.ingredients
        .get('paneer tikka')!
        .map((i) => [i.name.en, i.for, i.rate]),
    ).toEqual([
      ['Paneer', 'ALL', 360],
      ['Onion', 'REGULAR', undefined],
      ['Hing', 'JAIN', undefined],
    ]);
    expect(data.steps.get('paneer tikka')![0]).toMatchObject({
      minutes: 8,
      critical: true,
    });
    expect(errors).toEqual([
      {
        sheet: 'Ingredients',
        row: 5,
        message: 'For must be All, Regular only or Jain only',
      },
    ]);
  });

  it("builds kitchen pages: lines by type, do / don't groups, page fields from the first row", () => {
    const { data } = readKitchenRows({
      pages: [
        row(2, {
          section: 'Party',
          page: 'Event list',
          kind: 'Checklist',
          group: 'Serving',
          text: 'Chafing dish',
        }),
        row(3, {
          section: 'Party',
          page: 'Event list',
          group: 'Serving',
          text: 'Spoons',
        }),
        row(4, {
          section: 'Party',
          page: 'Event list',
          group: 'Cleaning',
          text: 'Garbage bags',
        }),
        row(5, {
          section: 'Party',
          page: 'Event list',
          group: "Don't",
          text: 'Never leave food uncovered',
        }),
        row(6, {
          section: 'Storage',
          page: 'Fridge',
          kind: 'Table',
          target: '1–4°C',
          text: 'Paneer',
          note: '3 days',
        }),
      ],
    });
    const party = data.pages.get('PARTY:event list')!;
    expect(party.kind).toBe('CHECKLIST');
    expect(party.groups.map((g) => [g.name.en, g.items.length])).toEqual([
      ['Serving', 2],
      ['Cleaning', 1],
    ]);
    expect(party.dontList).toEqual([{ en: 'Never leave food uncovered' }]);
    expect(data.pages.get('STORAGE:fridge')!.rows).toEqual([
      { item: { en: 'Paneer' }, notes: { en: '3 days' } },
    ]);
  });

  it('only reads its own section on a section screen', () => {
    const { data } = readKitchenRows(
      {
        pages: [
          row(2, { section: 'Cleaning', page: 'Greens', text: 'Wash' }),
          row(3, { section: 'Storage', page: 'Fridge', text: 'Paneer' }),
        ],
      },
      { pageSection: 'STORAGE' },
    );
    expect([...data.pages.keys()]).toEqual(['STORAGE:fridge']);
  });

  it('reports bad rows and duplicates with their row numbers', () => {
    const { errors } = readKitchenRows({
      amc: [
        row(2, { kind: 'Licence', name: 'FSSAI', expires: '31-13-2027' }),
        row(3, { kind: 'Licence', name: 'Fire NOC' }),
        row(4, { kind: 'AMC', name: 'fire noc' }),
      ],
      checklists: [
        row(2, {
          name: 'Opening',
          item: 'Fridge',
          type: 'Temperature',
          min: '5',
          max: '1',
          due: '25:00',
        }),
      ],
    });
    expect(errors.map((e) => `${e.sheet}:${e.row}`)).toEqual([
      'Checklists:2',
      'AMC & Licences:2',
      'AMC & Licences:4',
    ]);
    expect(errors[0].message).toContain('Remind after');
    expect(errors[0].message).toContain('Min is above Max');
  });
});

describe('kitchen sheets — workbook round trip', () => {
  it('reads back the template it writes, every sheet, with no errors', async () => {
    const buf = await buildKitchenWorkbook([...SHEET_IDS], exampleRows(), {
      restaurantName: 'Test Kitchen',
      mode: 'template',
    });
    const { rows, errors } = await readKitchenWorkbook(buf, 'kitchen.xlsx');
    expect(errors).toEqual([]);
    expect(Object.keys(rows).sort()).toEqual([...SHEET_IDS].sort());
    const read = readKitchenRows(rows);
    expect(read.errors).toEqual([]);
    expect(read.data.dishes.size).toBe(2);
    expect(read.data.ingredients.get('paneer tikka')).toHaveLength(5);
    expect(read.data.amc.find((a) => a.name === 'FSSAI licence')).toMatchObject(
      {
        issuedOn: '2026-04-01',
        expiresOn: '2027-03-31',
        cycle: 'YEARLY',
      },
    );
    expect(read.data.checklists.get('opening')!.items[1]).toMatchObject({
      kind: 'TEMP',
      min: 1,
      max: 4,
    });
  });

  it('finds a sheet by its headings when it was renamed (or is a .csv)', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('My suppliers');
    ws.addRow(['Name', 'Category', 'Phone']);
    ws.addRow(['City Gas', 'Gas', '98000']);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const { rows } = await readKitchenWorkbook(buf, 'suppliers.xlsx');
    expect(rows.vendors).toHaveLength(1);
    expect(readKitchenRows(rows).data.vendors[0]).toMatchObject({
      name: 'City Gas',
      category: 'GAS',
      phone: '98000',
    });
  });

  it('never writes a cell that starts a formula', async () => {
    const buf = await buildKitchenWorkbook(
      ['vendors'],
      { vendors: [{ category: 'Gas', name: '=HYPERLINK("x")' }] },
      {
        restaurantName: 'T',
        mode: 'export',
      },
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.getWorksheet('Vendors')!.getCell('B2').value).toBe(
      '\'=HYPERLINK("x")',
    );
  });
});
