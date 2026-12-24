// Menu bulk import / export: the Excel template, parsing an uploaded sheet,
// working out what it would change, and the shareable PDF catalogue.
// Everything here is pure (no database) so it can be unit tested; the
// service loads the branch's current menu, calls planMenuImport and applies
// the result in one transaction.
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  cellText,
  loadSheet,
  normHeading,
  parseNumber,
  safeCell,
} from '../../common/sheets';
import {
  brandFonts,
  mixedFonts,
  mixedHeight,
  mixedText,
} from '../../common/pdf-fonts';

export type SpiceLevel = 'NONE' | 'MILD' | 'MEDIUM' | 'HOT' | 'EXTRA_HOT';

const SPICE_LABELS: Record<SpiceLevel, string> = {
  NONE: 'None',
  MILD: 'Mild',
  MEDIUM: 'Medium',
  HOT: 'Hot',
  EXTRA_HOT: 'Extra hot',
};

type ColumnKey =
  | 'category'
  | 'name'
  | 'price'
  | 'halfPrice'
  | 'variants'
  | 'taxRatePercent'
  | 'isVeg'
  | 'description'
  | 'sku'
  | 'barcode'
  | 'costPrice'
  | 'prepTimeMinutes'
  | 'spiceLevel'
  | 'station'
  | 'isActive'
  | 'isFavorite'
  | 'sendToKitchen'
  | 'counterSlip';

interface Column {
  key: ColumnKey;
  header: string;
  /** Other headings accepted on import (lower-cased, spaces collapsed). */
  aliases: string[];
  width: number;
  required?: boolean;
  help: string;
}

export const MENU_COLUMNS: Column[] = [
  {
    key: 'category',
    header: 'Category',
    aliases: ['category name', 'section'],
    width: 20,
    required: true,
    help: 'Created automatically if it does not exist yet.',
  },
  {
    key: 'name',
    header: 'Item name',
    aliases: ['item', 'name', 'dish', 'product'],
    width: 30,
    required: true,
    help: 'Items are matched by SKU if given, otherwise by name — a matching item is updated, anything new is added.',
  },
  {
    key: 'price',
    header: 'Price',
    aliases: ['full price', 'selling price', 'mrp', 'rate'],
    width: 10,
    required: true,
    help: 'Selling price including tax, numbers only (e.g. 249 or 249.50).',
  },
  {
    key: 'halfPrice',
    header: 'Half price',
    aliases: ['half'],
    width: 11,
    help: 'Optional. Fill it to offer a half portion.',
  },
  {
    key: 'variants',
    header: 'Variants',
    aliases: ['variant', 'options', 'types', 'sizes', 'rates'],
    width: 30,
    help: 'Optional. Different rates for the same item, as Name=Price separated by ";", e.g. Plain=60; Butter=80; Oil=70. Price can then be left empty (the first variant\'s rate is used). Write "none" to remove variants.',
  },
  {
    key: 'taxRatePercent',
    header: 'Tax %',
    aliases: ['tax', 'gst', 'gst %', 'tax rate'],
    width: 8,
    help: 'GST included in the price, e.g. 5. Defaults to 0.',
  },
  {
    key: 'isVeg',
    header: 'Veg',
    aliases: ['veg/non-veg', 'veg / non-veg', 'type', 'is veg'],
    width: 10,
    help: 'Yes for veg, No for non-veg. Defaults to Yes.',
  },
  {
    key: 'description',
    header: 'Description',
    aliases: ['details'],
    width: 40,
    help: 'Optional. Shown on the QR menu and the catalogue.',
  },
  {
    key: 'sku',
    header: 'SKU',
    aliases: ['code', 'item code'],
    width: 12,
    help: 'Optional short code. Give each item its own.',
  },
  {
    key: 'barcode',
    header: 'Barcode',
    aliases: [],
    width: 14,
    help: 'Optional.',
  },
  {
    key: 'costPrice',
    header: 'Cost price',
    aliases: ['cost'],
    width: 11,
    help: 'Optional, for profit reports. Never shown to guests.',
  },
  {
    key: 'prepTimeMinutes',
    header: 'Prep time (min)',
    aliases: ['prep time', 'prep minutes'],
    width: 15,
    help: 'Optional, whole minutes.',
  },
  {
    key: 'spiceLevel',
    header: 'Spice level',
    aliases: ['spice'],
    width: 12,
    help: 'None, Mild, Medium, Hot or Extra hot.',
  },
  {
    key: 'station',
    header: 'Kitchen station',
    aliases: ['station', 'kitchen'],
    width: 16,
    help: 'Optional, e.g. Tandoor or Bar. Created if new.',
  },
  {
    key: 'isActive',
    header: 'Available',
    aliases: ['active', 'in stock', 'status'],
    width: 11,
    help: 'No hides the item from billing and the QR menu. Defaults to Yes.',
  },
  {
    key: 'isFavorite',
    header: 'Favourite',
    aliases: ['favorite', 'fav', 'starred', 'popular', 'bestseller'],
    width: 11,
    help: 'Yes puts it in "Favourite items" first on the POS and at the top of the QR menu. Defaults to No.',
  },
  {
    key: 'sendToKitchen',
    header: 'Send to kitchen',
    aliases: ['kot', 'to kitchen', 'kitchen order'],
    width: 15,
    help: 'No for items served straight from the counter (cold drinks, water bottles): they are billed but never printed on a KOT. Defaults to Yes.',
  },
  {
    key: 'counterSlip',
    header: 'Counter slip',
    aliases: ['counter', 'counter print', 'print on counter'],
    width: 13,
    help: 'Only for items with Send to kitchen = No. Yes prints them on the counter slip (counter printer); No means no KOT or slip at all. Defaults to Yes.',
  },
];

export const MAX_IMPORT_ROWS = 3000;

/** One menu item as it appears in a sheet (export) or was read from one. */
export interface MenuRow {
  category: string;
  name: string;
  price: number;
  halfPrice?: number | null;
  /** [] clears the item's variants; undefined leaves them as they are. */
  variants?: { name: string; price: number }[];
  taxRatePercent?: number;
  isVeg?: boolean;
  description?: string | null;
  sku?: string | null;
  barcode?: string | null;
  costPrice?: number | null;
  prepTimeMinutes?: number | null;
  spiceLevel?: SpiceLevel;
  station?: string | null;
  isActive?: boolean;
  isFavorite?: boolean;
  sendToKitchen?: boolean;
  /** Not sent to the kitchen: counter slip (true) or no ticket (false). */
  counterSlip?: boolean;
}

/**
 * One food app's price for an item, read from its "<App> price" column:
 * price null = the menu price; isAvailable false = not sold on that app.
 */
export interface AppPriceCell {
  price: number | null;
  isAvailable: boolean;
}

export interface ParsedRow extends MenuRow {
  /** Spreadsheet row number, for error messages. */
  row: number;
  /** Food-app columns the row filled in, by app name (blank cells are left out). */
  appPrices?: Record<string, AppPriceCell>;
}

/** The heading of a food app's price column. */
export const appColumnHeader = (app: string) => `${app} price`;

/**
 * A food-app price cell: a price ("110"), a markup on the menu price
 * ("+15%" or "15%"), "No" (not sold on the app) or "Menu" (the menu price).
 * Blank = leave as it is (undefined).
 */
export function parseAppPriceCell(
  text: string,
  menuPrice: number,
): AppPriceCell | undefined | { error: string } {
  const v = text.trim().toLowerCase();
  if (v === '') return undefined;
  if (/^(n|no|off|false|not sold|unavailable|hidden|x|-)$/.test(v))
    return { price: null, isAvailable: false };
  if (/^(menu|same|menu price|default|yes|y|on)$/.test(v))
    return { price: null, isAvailable: true };
  if (v.includes('%')) {
    const pct = Number(v.replace(/[%+\s]/g, ''));
    if (!Number.isFinite(pct) || pct < -90 || pct > 300)
      return { error: `"${text}" is not a markup like +15%` };
    return {
      price: Math.round(menuPrice * (1 + pct / 100) * 100) / 100,
      isAvailable: true,
    };
  }
  const n = parseNumber(text);
  if (n === null || Number.isNaN(n) || n < 0 || n > 1_000_000)
    return {
      error: `"${text}" is not a price, a markup like +15%, Menu or No`,
    };
  return { price: Math.round(n * 100) / 100, isAvailable: true };
}

export interface RowError {
  row: number;
  message: string;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const yesNo = (v: boolean | undefined) => (v === false ? 'No' : 'Yes');

const APP_COLUMN_HELP =
  'Price on this food app. Blank = the menu price (or, when updating, leave as it is). A price (e.g. 289), a markup on the menu price (e.g. +15%), Menu to go back to the menu price, or No if the item is not sold on this app.';

/** Rows for export: the item plus its price on each food app, by app name. */
export type ExportRow = MenuRow & {
  appPrices?: Record<string, AppPriceCell>;
};

export async function buildMenuWorkbook(
  rows: ExportRow[],
  opts: { restaurantName: string; example?: boolean; apps?: string[] },
): Promise<Buffer> {
  const apps = opts.apps ?? [];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'F Cartel';
  const ws = wb.addWorksheet('Menu');
  ws.columns = [
    ...MENU_COLUMNS.map((c) => ({
      header: c.header,
      key: c.key as string,
      width: c.width,
    })),
    // One price column per food app, after the fixed ones.
    ...apps.map((a, i) => ({
      header: appColumnHeader(a),
      key: `app${i}`,
      width: Math.max(12, appColumnHeader(a).length + 2),
    })),
  ];
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((cell, i) => {
    const col = MENU_COLUMNS[i - 1];
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      // Food-app columns in blue, so they stand apart from the menu's own.
      fgColor: {
        argb: col ? (col.required ? 'FFC0283A' : 'FF444444') : 'FF1C5FA8',
      },
    };
    cell.note = col ? col.help : APP_COLUMN_HELP;
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const sample: MenuRow[] = opts.example
    ? [
        {
          category: 'Starters',
          name: 'Paneer Tikka',
          price: 249,
          halfPrice: 149,
          taxRatePercent: 5,
          isVeg: true,
          description:
            'Cottage cheese marinated in spiced yoghurt, grilled in the tandoor',
          sku: 'ST01',
          spiceLevel: 'MEDIUM',
          station: 'Tandoor',
          isActive: true,
        },
        {
          category: 'Starters',
          name: 'Chicken 65',
          price: 289,
          taxRatePercent: 5,
          isVeg: false,
          sku: 'ST02',
          spiceLevel: 'HOT',
          isActive: true,
        },
        {
          category: 'South Indian',
          name: 'Dosa',
          price: 60,
          taxRatePercent: 5,
          isVeg: true,
          sku: 'SI01',
          variants: [
            { name: 'Plain', price: 60 },
            { name: 'Butter', price: 80 },
            { name: 'Oil', price: 70 },
          ],
          isActive: true,
        },
        {
          category: 'Beverages',
          name: 'Masala Chaas',
          price: 60,
          taxRatePercent: 5,
          isVeg: true,
          sku: 'BV01',
          station: 'Bar',
          isActive: true,
        },
        {
          category: 'Beverages',
          name: 'Water Bottle',
          price: 20,
          isVeg: true,
          sku: 'BV02',
          isActive: true,
          sendToKitchen: false,
        },
      ]
    : rows;
  const appCell = (c: AppPriceCell | undefined) =>
    !c ? null : !c.isAvailable ? 'No' : c.price;
  for (const r of sample) {
    const own = (r as ExportRow).appPrices ?? {};
    // The template shows the markup idea on the first app.
    const appCells = Object.fromEntries(
      apps.map((a, i) => [
        `app${i}`,
        opts.example
          ? i === 0
            ? r.sendToKitchen === false
              ? 'No'
              : '+15%'
            : null
          : appCell(own[a]),
      ]),
    );
    ws.addRow({
      ...appCells,
      category: safeCell(r.category),
      name: safeCell(r.name),
      price: r.price,
      halfPrice: r.halfPrice ?? null,
      variants: formatVariants(r.variants),
      taxRatePercent: r.taxRatePercent ?? 0,
      isVeg: yesNo(r.isVeg),
      description: safeCell(r.description),
      sku: safeCell(r.sku),
      barcode: safeCell(r.barcode),
      costPrice: r.costPrice ?? null,
      prepTimeMinutes: r.prepTimeMinutes ?? null,
      spiceLevel: SPICE_LABELS[r.spiceLevel ?? 'NONE'],
      station: safeCell(r.station),
      isActive: yesNo(r.isActive),
      isFavorite: r.isFavorite ? 'Yes' : 'No',
      sendToKitchen: r.sendToKitchen === false ? 'No' : 'Yes',
      counterSlip: r.counterSlip === false ? 'No' : 'Yes',
    });
  }

  // Drop-downs for the fixed-choice columns, far enough down for a big menu.
  const last = Math.max(500, sample.length + 200);
  const colLetter = (key: ColumnKey) =>
    String.fromCharCode(65 + MENU_COLUMNS.findIndex((c) => c.key === key));
  // Range validations exist in exceljs but are missing from its typings.
  const validations = (
    ws as unknown as {
      dataValidations: { add(range: string, v: ExcelJS.DataValidation): void };
    }
  ).dataValidations;
  const list = (key: ColumnKey, values: string[]) =>
    validations.add(`${colLetter(key)}2:${colLetter(key)}${last}`, {
      type: 'list',
      allowBlank: true,
      formulae: [`"${values.join(',')}"`],
    });
  list('isVeg', ['Yes', 'No']);
  list('isActive', ['Yes', 'No']);
  list('isFavorite', ['Yes', 'No']);
  list('sendToKitchen', ['Yes', 'No']);
  list('counterSlip', ['Yes', 'No']);
  list('spiceLevel', Object.values(SPICE_LABELS));
  for (const key of ['price', 'halfPrice', 'costPrice'] as const) {
    ws.getColumn(key).numFmt = '0.00';
  }

  const help = wb.addWorksheet('How to fill');
  help.columns = [
    { header: 'Column', key: 'c', width: 18 },
    { header: 'Required', key: 'r', width: 10 },
    { header: 'What to enter', key: 'h', width: 90 },
  ];
  help.getRow(1).font = { bold: true };
  for (const c of MENU_COLUMNS) {
    help.addRow({ c: c.header, r: c.required ? 'Yes' : '', h: c.help });
  }
  for (const a of apps) {
    help.addRow({ c: appColumnHeader(a), r: '', h: APP_COLUMN_HELP });
  }
  help.addRow({});
  for (const line of [
    `Menu for ${opts.restaurantName}. Keep one item per row on the "Menu" sheet and leave the heading row as it is.`,
    'Categories are created in the order they first appear. Existing items not in the sheet are left untouched — nothing is deleted.',
    'When updating an existing item, an empty cell keeps its current value.',
    'Upload it from Menu → Import / Export → Import from Excel. You will see a preview before anything is saved.',
  ]) {
    help.addRow({ c: '', r: '', h: line });
  }
  help.getColumn('h').alignment = { wrapText: true, vertical: 'top' };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

function parseBool(
  s: string,
  yes: RegExp,
  no: RegExp,
): boolean | null | undefined {
  if (s === '') return undefined;
  const v = s.toLowerCase().trim();
  if (no.test(v)) return false;
  if (yes.test(v)) return true;
  return null;
}
const parseYesNo = (s: string) =>
  parseBool(
    s,
    /^(y|yes|true|1|active|available|in stock|on)$/,
    /^(n|no|false|0|inactive|unavailable|out of stock|off|hidden)$/,
  );
const parseVeg = (s: string) =>
  parseBool(
    s,
    /^(y|yes|true|1|veg|vegetarian|v|green)$/,
    /^(n|no|false|0|non[- ]?veg|nonveg|non[- ]?vegetarian|nv|egg|red)$/,
  );

function parseSpice(s: string): SpiceLevel | null | undefined {
  if (s === '') return undefined;
  const v = normHeading(s).replace(/[_-]/g, ' ');
  const hit = (Object.entries(SPICE_LABELS) as [SpiceLevel, string][]).find(
    ([key, label]) =>
      normHeading(label) === v || key.toLowerCase().replace('_', ' ') === v,
  );
  if (hit) return hit[0];
  if (v === 'no' || v === 'not spicy' || v === '0') return 'NONE';
  if (v === 'very hot' || v === 'extra spicy') return 'EXTRA_HOT';
  if (v === 'spicy') return 'HOT';
  return null;
}

export async function parseMenuFile(
  buf: Buffer,
  fileName: string,
  /** The branch's food apps: "<App> price" (or just "<App>") columns are read. */
  apps: string[] = [],
): Promise<{ rows: ParsedRow[]; errors: RowError[]; appColumns: string[] }> {
  const ws = await loadSheet(buf, fileName, 'Menu');

  // Find the heading row (the first row that names both Category and Item name)
  // so a title line or two above the table doesn't matter.
  let headRow = 0;
  const colOf = new Map<ColumnKey, number>();
  const appCol = new Map<string, number>();
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !headRow; r++) {
    const found = new Map<ColumnKey, number>();
    const foundApps = new Map<string, number>();
    ws.getRow(r).eachCell((cell, c) => {
      const h = normHeading(cellText(cell.value));
      const col = MENU_COLUMNS.find(
        (m) => normHeading(m.header) === h || m.aliases.includes(h),
      );
      if (col && !found.has(col.key)) {
        found.set(col.key, c);
        return;
      }
      const app = apps.find(
        (a) =>
          normHeading(appColumnHeader(a)) === h ||
          normHeading(a) === h ||
          normHeading(`${a} rate`) === h,
      );
      if (app && !foundApps.has(app)) foundApps.set(app, c);
    });
    if (found.has('category') && found.has('name')) {
      headRow = r;
      found.forEach((v, k) => colOf.set(k, v));
      foundApps.forEach((v, k) => appCol.set(k, v));
    }
  }
  if (!headRow) {
    throw new Error(
      'Could not find the heading row. The sheet needs at least "Category", "Item name" and "Price" columns — download the template to start from.',
    );
  }
  if (!colOf.has('price')) throw new Error('The sheet has no "Price" column.');

  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (k: ColumnKey) => {
      const c = colOf.get(k);
      return c ? cellText(row.getCell(c).value) : '';
    };
    const category = get('category');
    const name = get('name');
    const priceText = get('price');
    if (!category && !name && !priceText) continue; // blank line

    if (rows.length + errors.length >= MAX_IMPORT_ROWS) {
      errors.push({
        row: r,
        message: `Only ${MAX_IMPORT_ROWS} items can be imported at once — split the file.`,
      });
      break;
    }
    const problems: string[] = [];
    if (!category) problems.push('Category is empty');
    if (!name) problems.push('Item name is empty');
    if (name.length > 120)
      problems.push('Item name is longer than 120 characters');
    if (category.length > 60)
      problems.push('Category is longer than 60 characters');

    const num = (
      k: ColumnKey,
      label: string,
      opts: { int?: boolean; max?: number } = {},
    ) => {
      const n = parseNumber(get(k));
      if (n === null) return null;
      if (
        Number.isNaN(n) ||
        n < 0 ||
        (opts.max !== undefined && n > opts.max) ||
        (opts.int && !Number.isInteger(n))
      ) {
        problems.push(
          `${label} "${get(k)}" is not a valid ${opts.int ? 'whole number' : 'number'}`,
        );
        return null;
      }
      return opts.int ? n : Math.round(n * 100) / 100;
    };
    const variantsText = get('variants');
    const parsedVariants = variantsText ? parseVariants(variantsText) : null;
    if (parsedVariants && 'error' in parsedVariants)
      problems.push(parsedVariants.error);
    const variants =
      parsedVariants && 'variants' in parsedVariants
        ? parsedVariants.variants
        : undefined;
    // With variants the item's price is the first variant's rate.
    const price = variants?.length ? variants[0].price : num('price', 'Price');
    if (price === null && !problems.some((p) => p.startsWith('Price')))
      problems.push('Price is empty');
    const halfPrice = num('halfPrice', 'Half price');
    const taxRatePercent = num('taxRatePercent', 'Tax %', { max: 100 });
    const costPrice = num('costPrice', 'Cost price');
    const prepTimeMinutes = num('prepTimeMinutes', 'Prep time', {
      int: true,
      max: 1440,
    });

    const isVeg = parseVeg(get('isVeg'));
    if (isVeg === null)
      problems.push(`Veg should be Yes or No, not "${get('isVeg')}"`);
    const isFavorite = parseYesNo(get('isFavorite'));
    if (isFavorite === null)
      problems.push(
        `Favourite should be Yes or No, not "${get('isFavorite')}"`,
      );
    const sendToKitchen = parseYesNo(get('sendToKitchen'));
    if (sendToKitchen === null)
      problems.push(
        `Send to kitchen should be Yes or No, not "${get('sendToKitchen')}"`,
      );
    const counterSlip = parseYesNo(get('counterSlip'));
    if (counterSlip === null)
      problems.push(
        `Counter slip should be Yes or No, not "${get('counterSlip')}"`,
      );
    const isActive = parseYesNo(get('isActive'));
    if (isActive === null)
      problems.push(`Available should be Yes or No, not "${get('isActive')}"`);
    const spiceLevel = parseSpice(get('spiceLevel'));
    if (spiceLevel === null)
      problems.push(
        `Spice level should be None, Mild, Medium, Hot or Extra hot, not "${get('spiceLevel')}"`,
      );

    let appPrices: Record<string, AppPriceCell> | undefined;
    for (const [app, c] of appCol) {
      const cell = parseAppPriceCell(
        cellText(row.getCell(c).value),
        price ?? 0,
      );
      if (cell === undefined) continue;
      if ('error' in cell) {
        problems.push(`${appColumnHeader(app)}: ${cell.error}`);
        continue;
      }
      (appPrices ??= {})[app] = cell;
    }

    if (problems.length) {
      errors.push({ row: r, message: problems.join('; ') });
      continue;
    }
    const opt = (k: ColumnKey, max = 500) => get(k).slice(0, max) || undefined;
    rows.push({
      row: r,
      category,
      name,
      price: price!,
      halfPrice: halfPrice ?? undefined,
      variants,
      taxRatePercent: taxRatePercent ?? undefined,
      isVeg: isVeg ?? undefined,
      description: opt('description', 1000),
      sku: opt('sku', 40),
      barcode: opt('barcode', 60),
      costPrice: costPrice ?? undefined,
      prepTimeMinutes: prepTimeMinutes ?? undefined,
      spiceLevel: spiceLevel ?? undefined,
      station: opt('station', 60),
      isActive: isActive ?? undefined,
      isFavorite: isFavorite ?? undefined,
      sendToKitchen: sendToKitchen ?? undefined,
      counterSlip: counterSlip ?? undefined,
      ...(appPrices ? { appPrices } : {}),
    });
  }

  // The same SKU twice in one file would update one item twice.
  const seenSku = new Map<string, number>();
  for (const r of rows) {
    if (!r.sku) continue;
    const k = r.sku.toLowerCase();
    const first = seenSku.get(k);
    if (first !== undefined) {
      errors.push({
        row: r.row,
        message: `SKU "${r.sku}" is also used on row ${first}`,
      });
    } else seenSku.set(k, r.row);
  }
  const dupRows = new Set(errors.map((e) => e.row));
  return {
    rows: rows.filter((r) => !dupRows.has(r.row)),
    errors: errors.sort((a, b) => a.row - b.row),
    appColumns: [...appCol.keys()],
  };
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

export interface ExistingMenu {
  categories: { id: string; name: string; sortOrder: number }[];
  stations: { id: string; name: string }[];
  items: { id: string; name: string; sku: string | null; categoryId: string }[];
}

export type ItemFields = Omit<MenuRow, 'category' | 'station'>;

export interface ImportPlan {
  newCategories: { name: string; sortOrder: number }[];
  newStations: string[];
  creates: {
    row: number;
    category: string;
    station?: string;
    data: ItemFields;
    appPrices?: Record<string, AppPriceCell>;
  }[];
  updates: {
    row: number;
    id: string;
    category: string;
    station?: string;
    data: Partial<ItemFields>;
    appPrices?: Record<string, AppPriceCell>;
  }[];
}

const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function planMenuImport(
  rows: ParsedRow[],
  existing: ExistingMenu,
): ImportPlan {
  const catByName = new Map(existing.categories.map((c) => [key(c.name), c]));
  const catNameById = new Map(
    existing.categories.map((c) => [c.id, key(c.name)]),
  );
  const stationNames = new Set(existing.stations.map((s) => key(s.name)));
  const bySku = new Map<string, (typeof existing.items)[number]>();
  const byName = new Map<string, (typeof existing.items)[number][]>();
  for (const it of existing.items) {
    if (it.sku) bySku.set(key(it.sku), it);
    const list = byName.get(key(it.name)) ?? [];
    list.push(it);
    byName.set(key(it.name), list);
  }

  const plan: ImportPlan = {
    newCategories: [],
    newStations: [],
    creates: [],
    updates: [],
  };
  let nextSort =
    Math.max(-1, ...existing.categories.map((c) => c.sortOrder)) + 1;
  const used = new Set<string>(); // existing item ids already matched by an earlier row

  for (const r of rows) {
    const catKey = key(r.category);
    if (
      !catByName.has(catKey) &&
      !plan.newCategories.some((c) => key(c.name) === catKey)
    ) {
      plan.newCategories.push({
        name: r.category.trim(),
        sortOrder: nextSort++,
      });
    }
    if (r.station && !stationNames.has(key(r.station))) {
      stationNames.add(key(r.station));
      plan.newStations.push(r.station.trim());
    }

    // SKU first; otherwise the name — preferring an item already in the same
    // category, so two "Lassi"s in different sections stay separate.
    let match = r.sku ? bySku.get(key(r.sku)) : undefined;
    if (!match) {
      const named = (byName.get(key(r.name)) ?? []).filter(
        (i) => !used.has(i.id),
      );
      match =
        named.find((i) => catNameById.get(i.categoryId) === catKey) ??
        (named.length === 1 ? named[0] : undefined);
    }
    if (match && used.has(match.id)) match = undefined;

    const { row, category, appPrices, ...rest } = r;
    const station = rest.station ?? undefined;
    delete rest.station;
    const fields: ItemFields = rest;
    if (match) {
      used.add(match.id);
      // Only what the sheet actually filled in; blank cells keep current values.
      const data = Object.fromEntries(
        Object.entries(fields).filter(([, v]) => v !== undefined),
      ) as Partial<ItemFields>;
      plan.updates.push({
        row,
        id: match.id,
        category,
        station,
        data,
        appPrices,
      });
    } else {
      plan.creates.push({ row, category, station, data: fields, appPrices });
    }
  }
  return plan;
}

// ---------------------------------------------------------------------------
// PDF catalogue
// ---------------------------------------------------------------------------

export interface CatalogueInput {
  restaurantName: string;
  branchName?: string;
  address?: string | null;
  phone?: string | null;
  currency: string;
  logoPath?: string | null;
  categories: {
    name: string;
    items: {
      name: string;
      description: string | null;
      price: number;
      halfPrice: number | null;
      variants?: { name: string; price: number }[];
      isVeg: boolean;
    }[];
  }[];
}

const ACCENT = '#C0283A';

export function buildCataloguePdf(input: CatalogueInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      bufferPages: true,
      info: { Title: `${input.restaurantName} — Menu` },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { rupee } = brandFonts(doc);
    // Menus are often written in Gujarati / Hindi: those runs get Noto fonts.
    const fonts = mixedFonts(doc);
    const { regular } = fonts;
    const symbol =
      input.currency === 'INR' ? (rupee ? '₹' : 'Rs. ') : `${input.currency} `;
    const money = (n: number) =>
      `${symbol}${n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const bottom = () => doc.page.height - doc.page.margins.bottom - 20;

    // Header
    let y = doc.page.margins.top;
    if (input.logoPath) {
      try {
        doc.image(input.logoPath, left + width / 2 - 28, y, {
          fit: [56, 56],
          align: 'center',
        });
        y += 64;
      } catch {
        // Unsupported image type (pdfkit reads PNG/JPEG only) — header without it.
      }
    }
    doc.fontSize(22).fillColor('#111111');
    mixedText(doc, fonts, input.restaurantName, left, y, {
      width,
      align: 'center',
      bold: true,
    });
    const sub = [input.address, input.phone].filter(Boolean).join('  ·  ');
    if (sub) {
      doc.fontSize(9).fillColor('#666666');
      mixedText(doc, fonts, sub, left, doc.y, {
        width,
        align: 'center',
      });
    }
    doc.moveDown(0.4);
    doc
      .font(fonts.bold)
      .fontSize(10)
      .fillColor(ACCENT)
      .text('MENU', { width, align: 'center', characterSpacing: 3 });
    doc.moveDown(1);

    const vegMark = (x: number, yy: number, veg: boolean) => {
      const c = veg ? '#1B8A3A' : '#B3261E';
      doc.save().lineWidth(0.8).strokeColor(c).rect(x, yy, 8, 8).stroke();
      doc
        .fillColor(c)
        .circle(x + 4, yy + 4, 2)
        .fill()
        .restore();
    };

    for (const cat of input.categories) {
      if (!cat.items.length) continue;
      if (doc.y > bottom() - 60) doc.addPage();
      doc.fontSize(13).fillColor(ACCENT);
      mixedText(doc, fonts, cat.name.toUpperCase(), left, doc.y, {
        width,
        characterSpacing: 1,
        bold: true,
      });
      const lineY = doc.y + 2;
      doc
        .moveTo(left, lineY)
        .lineTo(left + width, lineY)
        .lineWidth(0.6)
        .strokeColor('#E6C9CD')
        .stroke();
      doc.y = lineY + 8;

      for (const it of cat.items) {
        // Variants: "from ₹60" on the right, every rate on a line below.
        const variantLine = it.variants?.length
          ? it.variants
              .map((v) => `${v.name} ${money(v.price)}`)
              .join('   ·   ')
          : '';
        const priceText = it.variants?.length
          ? `from ${money(Math.min(...it.variants.map((v) => v.price)))}`
          : it.halfPrice != null
            ? `${money(it.halfPrice)} / ${money(it.price)}`
            : money(it.price);
        doc.font(fonts.bold).fontSize(10.5);
        const priceW = doc.widthOfString(priceText) + 4;
        const nameW = width - 16 - priceW - 12;
        const nameH = mixedHeight(doc, fonts, it.name, {
          width: nameW,
          bold: true,
        });
        doc.fontSize(8.5);
        const descH =
          (it.description
            ? mixedHeight(doc, fonts, it.description, { width: nameW }) + 2
            : 0) +
          (variantLine
            ? mixedHeight(doc, fonts, variantLine, {
                width: width - 16,
                bold: true,
              }) + 2
            : 0);
        if (doc.y + nameH + descH > bottom()) doc.addPage();

        const top = doc.y;
        vegMark(left, top + 2.5, it.isVeg);
        doc.fontSize(10.5).fillColor('#111111');
        mixedText(doc, fonts, it.name, left + 16, top, {
          width: nameW,
          bold: true,
        });
        doc.font(fonts.bold).text(priceText, left + width - priceW, top, {
          width: priceW,
          align: 'right',
        });
        doc.y = top + nameH;
        if (variantLine) {
          doc.fontSize(8.5).fillColor('#333333');
          mixedText(doc, fonts, variantLine, left + 16, doc.y + 1, {
            width: width - 16,
            bold: true,
          });
        }
        if (it.description) {
          doc.fontSize(8.5).fillColor('#666666');
          mixedText(doc, fonts, it.description, left + 16, doc.y + 1, {
            width: nameW,
          });
        }
        doc.y += 7;
      }
      doc.moveDown(0.8);
    }
    if (input.categories.every((c) => !c.items.length)) {
      doc
        .font(regular)
        .fontSize(11)
        .fillColor('#666666')
        .text('No items on the menu yet.', { width, align: 'center' });
    }

    // Footer on every page.
    const range = doc.bufferedPageRange();
    const halfNote = input.categories.some((c) =>
      c.items.some((i) => i.halfPrice != null),
    );
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      // Writing inside the bottom margin would otherwise start a new page.
      const fy = doc.page.height - doc.page.margins.bottom - 4;
      doc.page.margins.bottom = 0;
      const left2 = [
        'Prices include taxes.',
        halfNote ? 'Two prices = half / full portion.' : '',
        `Page ${i + 1} of ${range.count}`,
      ]
        .filter(Boolean)
        .join('  ·  ');
      doc
        .font(regular)
        .fontSize(7.5)
        .fillColor('#999999')
        .text(left2, left, fy, { width, align: 'center', lineBreak: false });
    }
    doc.end();
  });
}

/** "Plain=60; Butter=80" — how variants are written in the sheet. */
export function formatVariants(
  variants?: { name: string; price: number }[],
): string {
  return (variants ?? []).map((v) => `${v.name}=${v.price}`).join('; ');
}

/**
 * Reads a Variants cell: "Plain=60; Butter=80; Oil=70". Also accepts ":",
 * "-" or a space before the rate, "," / "|" / new lines between entries,
 * and ₹ / Rs / "/-" around the number. "none" (or "-") clears them.
 */
export function parseVariants(
  text: string,
): { variants: { name: string; price: number }[] } | { error: string } {
  const t = text.trim();
  if (/^(none|no|-|nil)$/i.test(t)) return { variants: [] };
  // A comma is a separator unless it is a thousands comma (1,120).
  const parts = t
    .split(/;|\||\n|,(?!\d{3}(?!\d))/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: { name: string; price: number }[] = [];
  for (const part of parts) {
    const m = part.match(
      /^(.*?)\s*(?:=|:|-|–|@)?\s*((?:rs\.?|inr|₹)?\s*\d[\d,]*(?:\.\d+)?\s*(?:\/-)?)$/i,
    );
    const name = m?.[1]
      .trim()
      .replace(/[=:\-–@]$/, '')
      .trim();
    const price = m ? parseNumber(m[2]) : null;
    if (!m || !name || price === null || Number.isNaN(price) || price < 0) {
      return {
        error: `Variant "${part}" should look like Name=Price, e.g. Butter=80`,
      };
    }
    if (name.length > 40)
      return { error: `Variant name "${name}" is longer than 40 characters` };
    if (out.some((v) => v.name.toLowerCase() === name.toLowerCase()))
      return { error: `Variant "${name}" is listed twice` };
    out.push({ name, price: Math.round(price * 100) / 100 });
  }
  if (out.length > 20) return { error: 'Up to 20 variants per item' };
  return { variants: out };
}
