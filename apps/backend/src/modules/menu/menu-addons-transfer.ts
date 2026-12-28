// Add-ons in the menu Excel file: two extra sheets next to "Menu".
//
//   Add-ons       one row per option: Add-on group | Min | Max | Option | Price | Default | Available
//   Item add-ons  one row per link:   Item name | Add-on group
//
// Like the menu sheet, an import only adds and updates: a group is matched by
// name, an option by name within its group, and options or links that are not
// in the file are left as they are. Pure (no database) so it can be unit tested.
import type ExcelJS from 'exceljs';
import { cellText, normHeading, parseNumber } from '../../common/sheets';
import type { RowError } from './menu-transfer';

export const ADDON_SHEET = 'Add-ons';
export const LINK_SHEET = 'Item add-ons';
export const MAX_ADDON_ROWS = 5000;

type AddonKey =
  'group' | 'min' | 'max' | 'option' | 'price' | 'isDefault' | 'isActive';
type LinkKey = 'item' | 'group';

interface Col<K> {
  key: K;
  header: string;
  aliases: string[];
  width: number;
  required?: boolean;
  help: string;
}

export const ADDON_COLUMNS: Col<AddonKey>[] = [
  {
    key: 'group',
    header: 'Add-on group',
    aliases: ['group', 'addon group', 'add on group', 'modifier group'],
    width: 30,
    required: true,
    help: 'e.g. "Choice of sauce" or "Extras". One row per option; repeat the group name on each of its rows. Matched by name: an existing group is updated.',
  },
  {
    key: 'min',
    header: 'Min',
    aliases: ['min selection', 'minimum', 'min select'],
    width: 7,
    help: 'How many options the guest must pick (0 = optional). Fill it on any row of the group; defaults to 0.',
  },
  {
    key: 'max',
    header: 'Max',
    aliases: ['max selection', 'maximum', 'max select'],
    width: 7,
    help: 'How many options the guest may pick at most. Defaults to 1, or to Min if Min is bigger.',
  },
  {
    key: 'option',
    header: 'Option',
    aliases: ['addon', 'add on', 'add-on', 'option name', 'modifier', 'item'],
    width: 34,
    required: true,
    help: 'The choice the guest picks, e.g. "Extra cheese". Matched by name within the group: an existing option is updated.',
  },
  {
    key: 'price',
    header: 'Price',
    aliases: ['extra price', 'price adjustment', 'rate'],
    width: 9,
    help: 'Added to the item price, numbers only. 0 or empty = free.',
  },
  {
    key: 'isDefault',
    header: 'Default',
    aliases: ['preselected', 'selected'],
    width: 9,
    help: 'Yes to have it ticked already. Defaults to No.',
  },
  {
    key: 'isActive',
    header: 'Available',
    aliases: ['active', 'in stock'],
    width: 10,
    help: 'No hides the option (sold out). Defaults to Yes.',
  },
];

export const LINK_COLUMNS: Col<LinkKey>[] = [
  {
    key: 'item',
    header: 'Item name',
    aliases: ['item', 'name', 'dish', 'menu item'],
    width: 36,
    required: true,
    help: 'A menu item, by its name on the Menu sheet or in your menu.',
  },
  {
    key: 'group',
    header: 'Add-on group',
    aliases: ['group', 'addon group', 'add on group', 'modifier group'],
    width: 34,
    required: true,
    help: 'A group from the Add-ons sheet (or one you already have). One row per group the item offers, in the order the guest should see them.',
  },
];

export interface AddonOptionRow {
  row: number;
  name: string;
  price: number;
  isDefault?: boolean;
  isActive?: boolean;
}
export interface AddonGroupRow {
  row: number;
  name: string;
  min?: number;
  max?: number;
  options: AddonOptionRow[];
}
export interface AddonLinkRow {
  row: number;
  item: string;
  group: string;
}
export interface ParsedAddons {
  /** False when the file has neither sheet. */
  present: boolean;
  groups: AddonGroupRow[];
  links: AddonLinkRow[];
  errors: RowError[];
}

export const addonKey = (s: string) =>
  s.toLowerCase().replace(/\s+/g, ' ').trim();

const yes = /^(y|yes|true|1|on|available|active|in stock)$/;
const no = /^(n|no|false|0|off|unavailable|inactive|out of stock|hidden)$/;
function yesNo(s: string): boolean | undefined | null {
  if (!s.trim()) return undefined;
  const v = s.trim().toLowerCase();
  if (yes.test(v)) return true;
  if (no.test(v)) return false;
  return null;
}

function findSheet(wb: ExcelJS.Workbook, name: string) {
  return wb.worksheets.find((w) => normHeading(w.name) === normHeading(name));
}

function headings<K extends string>(ws: ExcelJS.Worksheet, cols: Col<K>[]) {
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const found = new Map<K, number>();
    ws.getRow(r).eachCell((cell, c) => {
      const h = normHeading(cellText(cell.value));
      const col = cols.find(
        (m) => normHeading(m.header) === h || m.aliases.includes(h),
      );
      if (col && !found.has(col.key)) found.set(col.key, c);
    });
    if (cols.filter((c) => c.required).every((c) => found.has(c.key))) {
      return { headRow: r, colOf: found };
    }
  }
  return null;
}

/** Reads the "Add-ons" and "Item add-ons" sheets, if the workbook has them. */
export function parseAddonSheets(wb: ExcelJS.Workbook): ParsedAddons {
  const out: ParsedAddons = {
    present: false,
    groups: [],
    links: [],
    errors: [],
  };
  const err = (sheet: string, row: number, message: string) =>
    out.errors.push({ row, message: `${sheet}: ${message}` });

  const ws = findSheet(wb, ADDON_SHEET);
  if (ws && ws.rowCount > 0) {
    out.present = true;
    const h = headings(ws, ADDON_COLUMNS);
    if (!h) {
      err(
        ADDON_SHEET,
        1,
        'could not find the heading row (it needs "Add-on group" and "Option").',
      );
    } else {
      const byName = new Map<string, AddonGroupRow>();
      let count = 0;
      for (let r = h.headRow + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const get = (k: AddonKey) => {
          const c = h.colOf.get(k);
          return c ? cellText(row.getCell(c).value).trim() : '';
        };
        const groupName = get('group');
        const option = get('option');
        if (!groupName && !option) continue;
        if (++count > MAX_ADDON_ROWS) {
          err(ADDON_SHEET, r, `only ${MAX_ADDON_ROWS} options at once.`);
          break;
        }
        const problems: string[] = [];
        if (!groupName) problems.push('Add-on group is empty');
        if (!option) problems.push('Option is empty');
        if (groupName.length > 80) problems.push('Add-on group is too long');
        if (option.length > 120) problems.push('Option is too long');
        const int = (k: AddonKey, label: string) => {
          const n = parseNumber(get(k));
          if (n === null) return undefined;
          if (Number.isNaN(n) || n < 0 || n > 50 || !Number.isInteger(n)) {
            problems.push(`${label} "${get(k)}" is not a whole number`);
            return undefined;
          }
          return n;
        };
        const min = int('min', 'Min');
        const max = int('max', 'Max');
        const p = parseNumber(get('price'));
        if (p !== null && (Number.isNaN(p) || p < 0)) {
          problems.push(`Price "${get('price')}" is not a valid number`);
        }
        const isDefault = yesNo(get('isDefault'));
        const isActive = yesNo(get('isActive'));
        if (isDefault === null) problems.push('Default must be Yes or No');
        if (isActive === null) problems.push('Available must be Yes or No');
        if (problems.length) {
          err(ADDON_SHEET, r, problems.join('; '));
          continue;
        }
        const k = addonKey(groupName);
        let g = byName.get(k);
        if (!g) {
          g = { row: r, name: groupName, options: [] };
          byName.set(k, g);
          out.groups.push(g);
        }
        if (min !== undefined) g.min = min;
        if (max !== undefined) g.max = max;
        if (g.options.some((o) => addonKey(o.name) === addonKey(option))) {
          err(ADDON_SHEET, r, `"${option}" is listed twice in "${groupName}".`);
          continue;
        }
        g.options.push({
          row: r,
          name: option,
          price: p === null ? 0 : Math.round(p * 100) / 100,
          isDefault: isDefault ?? undefined,
          isActive: isActive ?? undefined,
        });
      }
      for (const g of out.groups) {
        if (g.min !== undefined && g.max !== undefined && g.max < g.min) {
          err(ADDON_SHEET, g.row, `"${g.name}": Max is smaller than Min.`);
        }
        if (g.max === 0) {
          err(ADDON_SHEET, g.row, `"${g.name}": Max must be at least 1.`);
        }
      }
    }
  }

  const ls = findSheet(wb, LINK_SHEET);
  if (ls && ls.rowCount > 0) {
    out.present = true;
    const h = headings(ls, LINK_COLUMNS);
    if (!h) {
      err(
        LINK_SHEET,
        1,
        'could not find the heading row (it needs "Item name" and "Add-on group").',
      );
    } else {
      const seen = new Set<string>();
      for (let r = h.headRow + 1; r <= ls.rowCount; r++) {
        const row = ls.getRow(r);
        const get = (k: LinkKey) => {
          const c = h.colOf.get(k);
          return c ? cellText(row.getCell(c).value).trim() : '';
        };
        const item = get('item');
        const group = get('group');
        if (!item && !group) continue;
        if (out.links.length >= MAX_ADDON_ROWS) {
          err(LINK_SHEET, r, `only ${MAX_ADDON_ROWS} rows at once.`);
          break;
        }
        if (!item || !group) {
          err(
            LINK_SHEET,
            r,
            !item ? 'Item name is empty' : 'Add-on group is empty',
          );
          continue;
        }
        const k = `${addonKey(item)}\u0000${addonKey(group)}`;
        if (seen.has(k)) continue; // the same link twice changes nothing
        seen.add(k);
        out.links.push({ row: r, item, group });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

export interface ExistingAddons {
  groups: {
    id: string;
    name: string;
    minSelect: number;
    maxSelect: number;
    isActive: boolean;
    modifiers: {
      id: string;
      name: string;
      priceAdjustment: number;
      isDefault: boolean;
      isActive: boolean;
      sortOrder: number;
    }[];
    /** Menu item ids it is already on. */
    itemIds: string[];
  }[];
  /** Item name (lower-cased) → ids, from the menu and from this import. */
  itemsByName: Map<string, string[]>;
  /** Item id → the link sort order it would get next. */
  nextLinkSort: Map<string, number>;
}

export interface AddonPlan {
  newGroups: {
    name: string;
    minSelect: number;
    maxSelect: number;
    options: {
      name: string;
      priceAdjustment: number;
      isDefault: boolean;
      isActive: boolean;
      sortOrder: number;
    }[];
  }[];
  groupUpdates: {
    id: string;
    name: string;
    data: { minSelect?: number; maxSelect?: number; isActive?: true };
  }[];
  newOptions: {
    groupId: string;
    name: string;
    priceAdjustment: number;
    isDefault: boolean;
    isActive: boolean;
    sortOrder: number;
  }[];
  optionUpdates: {
    id: string;
    data: { priceAdjustment?: number; isDefault?: boolean; isActive?: boolean };
  }[];
  /** groupName is set for a group created by this import. */
  links: {
    menuItemId: string;
    groupId?: string;
    groupName?: string;
    sortOrder: number;
  }[];
  errors: RowError[];
}

const groupLimits = (g: { min?: number; max?: number }) => {
  const minSelect = g.min ?? 0;
  const maxSelect = Math.max(g.max ?? 1, minSelect, 1);
  return { minSelect, maxSelect };
};

export function planAddonImport(
  parsed: ParsedAddons,
  existing: ExistingAddons,
): AddonPlan {
  const plan: AddonPlan = {
    newGroups: [],
    groupUpdates: [],
    newOptions: [],
    optionUpdates: [],
    links: [],
    errors: [],
  };
  // An active group wins over a deleted one with the same name.
  const byName = new Map<string, ExistingAddons['groups'][number]>();
  for (const g of existing.groups) {
    const k = addonKey(g.name);
    const cur = byName.get(k);
    if (!cur || (!cur.isActive && g.isActive)) byName.set(k, g);
  }
  const newNames = new Set<string>();

  for (const g of parsed.groups) {
    const cur = byName.get(addonKey(g.name));
    if (!cur) {
      const { minSelect, maxSelect } = groupLimits(g);
      plan.newGroups.push({
        name: g.name,
        minSelect,
        maxSelect,
        options: g.options.map((o, i) => ({
          name: o.name,
          priceAdjustment: o.price,
          isDefault: o.isDefault ?? false,
          isActive: o.isActive ?? true,
          sortOrder: i,
        })),
      });
      newNames.add(addonKey(g.name));
      continue;
    }
    const data: AddonPlan['groupUpdates'][number]['data'] = {};
    if (g.min !== undefined || g.max !== undefined) {
      const { minSelect, maxSelect } = groupLimits({
        min: g.min ?? cur.minSelect,
        max: g.max ?? cur.maxSelect,
      });
      if (minSelect !== cur.minSelect) data.minSelect = minSelect;
      if (maxSelect !== cur.maxSelect) data.maxSelect = maxSelect;
    }
    if (!cur.isActive) data.isActive = true;
    if (Object.keys(data).length) {
      plan.groupUpdates.push({ id: cur.id, name: cur.name, data });
    }
    let nextSort = Math.max(-1, ...cur.modifiers.map((m) => m.sortOrder)) + 1;
    for (const o of g.options) {
      const m = cur.modifiers.find(
        (x) => addonKey(x.name) === addonKey(o.name),
      );
      if (!m) {
        plan.newOptions.push({
          groupId: cur.id,
          name: o.name,
          priceAdjustment: o.price,
          isDefault: o.isDefault ?? false,
          isActive: o.isActive ?? true,
          sortOrder: nextSort++,
        });
        continue;
      }
      const od: AddonPlan['optionUpdates'][number]['data'] = {};
      if (o.price !== m.priceAdjustment) od.priceAdjustment = o.price;
      if (o.isDefault !== undefined && o.isDefault !== m.isDefault)
        od.isDefault = o.isDefault;
      // Listing an option again brings it back unless the row says No.
      const active = o.isActive ?? true;
      if (active !== m.isActive) od.isActive = active;
      if (Object.keys(od).length)
        plan.optionUpdates.push({ id: m.id, data: od });
    }
  }

  const nextSort = new Map(existing.nextLinkSort);
  for (const l of parsed.links) {
    const ids = existing.itemsByName.get(addonKey(l.item)) ?? [];
    if (!ids.length) {
      plan.errors.push({
        row: l.row,
        message: `${LINK_SHEET}: no menu item called "${l.item}".`,
      });
      continue;
    }
    const gk = addonKey(l.group);
    const cur = byName.get(gk);
    if (!cur && !newNames.has(gk)) {
      plan.errors.push({
        row: l.row,
        message: `${LINK_SHEET}: no add-on group called "${l.group}" (add it on the ${ADDON_SHEET} sheet).`,
      });
      continue;
    }
    // Two items with the same name (in different categories) both get it.
    for (const menuItemId of ids) {
      if (cur && cur.itemIds.includes(menuItemId)) continue;
      const sortOrder = nextSort.get(menuItemId) ?? 0;
      nextSort.set(menuItemId, sortOrder + 1);
      plan.links.push(
        cur
          ? { menuItemId, groupId: cur.id, sortOrder }
          : { menuItemId, groupName: l.group, sortOrder },
      );
    }
  }
  return plan;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

export interface AddonExport {
  groups: {
    name: string;
    minSelect: number;
    maxSelect: number;
    options: {
      name: string;
      price: number;
      isDefault: boolean;
      isActive: boolean;
    }[];
  }[];
  links: { item: string; group: string }[];
}

function head<K>(ws: ExcelJS.Worksheet, cols: Col<K>[]) {
  ws.columns = cols.map((c) => ({
    header: c.header,
    key: String(c.key),
    width: c.width,
  }));
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.eachCell((cell, i) => {
    const col = cols[i - 1];
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col.required ? 'FFC0283A' : 'FF444444' },
    };
    cell.note = col.help;
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

/** Adds the two add-on sheets (before "How to fill", if there is one). */
export function addAddonSheets(wb: ExcelJS.Workbook, data: AddonExport) {
  const ws = wb.addWorksheet(ADDON_SHEET);
  head(ws, ADDON_COLUMNS);
  for (const g of data.groups) {
    g.options.forEach((o, i) => {
      ws.addRow({
        group: g.name,
        min: i === 0 ? g.minSelect : null,
        max: i === 0 ? g.maxSelect : null,
        option: o.name,
        price: o.price,
        isDefault: o.isDefault ? 'Yes' : 'No',
        isActive: o.isActive ? 'Yes' : 'No',
      });
    });
  }
  ws.getColumn('price').numFmt = '0.00';
  const ls = wb.addWorksheet(LINK_SHEET);
  head(ls, LINK_COLUMNS);
  for (const l of data.links) ls.addRow(l);
}

export const ADDON_HELP = [
  `Add-ons: on the "${ADDON_SHEET}" sheet write one row per option (group, min, max, option, price). On the "${LINK_SHEET}" sheet write which group each item offers, one row per item and group.`,
  'Add-on groups and options are matched by name; nothing that is missing from the file is deleted.',
];
