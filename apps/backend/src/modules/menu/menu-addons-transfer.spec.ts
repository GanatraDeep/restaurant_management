import ExcelJS from 'exceljs';
import {
  addAddonSheets,
  parseAddonSheets,
  planAddonImport,
  type ExistingAddons,
} from './menu-addons-transfer';

function book(addons: unknown[][], links: unknown[][]) {
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet('Add-ons');
  a.addRow([
    'Add-on group',
    'Min',
    'Max',
    'Option',
    'Price',
    'Default',
    'Available',
  ]);
  addons.forEach((r) => a.addRow(r));
  const l = wb.addWorksheet('Item add-ons');
  l.addRow(['Item name', 'Add-on group']);
  links.forEach((r) => l.addRow(r));
  return wb;
}

const empty = (): ExistingAddons => ({
  groups: [],
  itemsByName: new Map([
    ['paneer tikka', ['i1']],
    ['dosa', ['i2', 'i3']],
  ]),
  nextLinkSort: new Map([['i1', 2]]),
});

describe('menu add-on sheets', () => {
  it('reads groups, options and links', () => {
    const p = parseAddonSheets(
      book(
        [
          ['Extras', 0, 3, 'Cheese', 40, '', ''],
          ['Extras', '', '', 'Paneer', 60, 'Yes', 'No'],
          ['Sauce', 1, 1, 'Mint', '', '', ''],
        ],
        [
          ['Paneer Tikka', 'Extras'],
          ['Paneer Tikka', 'extras'],
          ['Dosa', 'Sauce'],
        ],
      ),
    );
    expect(p.errors).toEqual([]);
    expect(
      p.groups.map((g) => [g.name, g.min, g.max, g.options.length]),
    ).toEqual([
      ['Extras', 0, 3, 2],
      ['Sauce', 1, 1, 1],
    ]);
    expect(p.groups[0].options[1]).toMatchObject({
      price: 60,
      isDefault: true,
      isActive: false,
    });
    expect(p.links).toHaveLength(2); // the duplicate link is dropped
  });

  it('reports bad rows with the sheet name', () => {
    const p = parseAddonSheets(
      book([['Extras', 2, 1, 'Cheese', 'abc', 'maybe', '']], [['', 'Extras']]),
    );
    expect(p.errors.map((e) => e.message)).toEqual([
      expect.stringContaining('Add-ons: Price "abc"'),
      expect.stringContaining('Item add-ons: Item name is empty'),
    ]);
  });

  it('plans new groups and links, including items with the same name', () => {
    const p = parseAddonSheets(
      book(
        [['Sauce', 1, 1, 'Mint', 0, '', '']],
        [
          ['Dosa', 'Sauce'],
          ['Paneer Tikka', 'Sauce'],
          ['Pizza', 'Sauce'],
          ['Dosa', 'Missing'],
        ],
      ),
    );
    const plan = planAddonImport(p, empty());
    expect(plan.newGroups).toEqual([
      expect.objectContaining({ name: 'Sauce', minSelect: 1, maxSelect: 1 }),
    ]);
    expect(plan.links).toEqual([
      { menuItemId: 'i2', groupName: 'Sauce', sortOrder: 0 },
      { menuItemId: 'i3', groupName: 'Sauce', sortOrder: 0 },
      { menuItemId: 'i1', groupName: 'Sauce', sortOrder: 2 },
    ]);
    expect(plan.errors.map((e) => e.message)).toEqual([
      expect.stringContaining('no menu item called "Pizza"'),
      expect.stringContaining('no add-on group called "Missing"'),
    ]);
  });

  it('updates an existing group by name and keeps existing links', () => {
    const existing = empty();
    existing.groups.push({
      id: 'g1',
      name: 'Extras',
      minSelect: 0,
      maxSelect: 1,
      isActive: true,
      itemIds: ['i1'],
      modifiers: [
        {
          id: 'm1',
          name: 'Cheese',
          priceAdjustment: 30,
          isDefault: false,
          isActive: false,
          sortOrder: 0,
        },
        {
          id: 'm2',
          name: 'Olives',
          priceAdjustment: 20,
          isDefault: false,
          isActive: true,
          sortOrder: 1,
        },
      ],
    });
    const p = parseAddonSheets(
      book(
        [
          ['EXTRAS', '', 2, 'cheese', 40, '', ''],
          ['Extras', '', '', 'Paneer', 60, '', ''],
        ],
        [
          ['Paneer Tikka', 'Extras'],
          ['Dosa', 'Extras'],
        ],
      ),
    );
    const plan = planAddonImport(p, existing);
    expect(plan.newGroups).toEqual([]);
    expect(plan.groupUpdates).toEqual([
      { id: 'g1', name: 'Extras', data: { maxSelect: 2 } },
    ]);
    expect(plan.optionUpdates).toEqual([
      { id: 'm1', data: { priceAdjustment: 40, isActive: true } },
    ]);
    expect(plan.newOptions).toEqual([
      expect.objectContaining({
        groupId: 'g1',
        name: 'Paneer',
        priceAdjustment: 60,
        sortOrder: 2,
      }),
    ]);
    // Paneer Tikka already has it; both Dosas get it.
    expect(plan.links.map((l) => l.menuItemId)).toEqual(['i2', 'i3']);
  });

  it('writes sheets that read back the same', async () => {
    const wb = new ExcelJS.Workbook();
    addAddonSheets(wb, {
      groups: [
        {
          name: 'Extras',
          minSelect: 0,
          maxSelect: 2,
          options: [
            { name: 'Cheese', price: 40, isDefault: false, isActive: true },
            { name: 'Paneer', price: 60, isDefault: true, isActive: false },
          ],
        },
      ],
      links: [{ item: 'Dosa', group: 'Extras' }],
    });
    const back = new ExcelJS.Workbook();
    await back.xlsx.load((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    const p = parseAddonSheets(back);
    expect(p.errors).toEqual([]);
    expect(p.groups[0]).toMatchObject({ name: 'Extras', min: 0, max: 2 });
    expect(
      p.groups[0].options.map((o) => [
        o.name,
        o.price,
        o.isDefault,
        o.isActive,
      ]),
    ).toEqual([
      ['Cheese', 40, false, true],
      ['Paneer', 60, true, false],
    ]);
    expect(p.links).toEqual([{ row: 2, item: 'Dosa', group: 'Extras' }]);
  });
});
