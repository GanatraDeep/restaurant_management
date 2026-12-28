import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { loadWorkbook } from '../../common/sheets';
import { localUploadPath } from '../../common/upload/image-upload.config';
import { PrismaService } from '../../prisma/prisma.service';
import { itemVariants } from './menu-variants';
import {
  buildCataloguePdf,
  buildMenuWorkbook,
  parseMenuFile,
  planMenuImport,
  type ImportPlan,
  type MenuRow,
  type RowError,
} from './menu-transfer';
import {
  addAddonSheets,
  addonKey,
  parseAddonSheets,
  planAddonImport,
  type AddonExport,
  type AddonPlan,
  type ParsedAddons,
} from './menu-addons-transfer';

export interface ImportResult {
  applied: boolean;
  categoriesCreated: string[];
  stationsCreated: string[];
  itemsCreated: number;
  itemsUpdated: number;
  errors: RowError[];
  /** Null when the file has no add-on sheets. */
  addons: {
    groupsCreated: number;
    groupsUpdated: number;
    optionsCreated: number;
    optionsUpdated: number;
    linksCreated: number;
  } | null;
  /** First rows of each kind, for the preview. */
  sample: {
    row: number;
    action: 'add' | 'update';
    category: string;
    name: string;
    price?: number;
  }[];
}

const num = (v: unknown) => (v == null ? null : Number(v));
/** Placeholder id of an item this import creates (see apply). */
const NEW_ITEM = 'new:';

@Injectable()
export class MenuTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async branchInfo(branchId: string) {
    return this.prisma.branch.findUniqueOrThrow({
      where: { id: branchId },
      select: {
        name: true,
        address: true,
        phone: true,
        restaurant: { select: { name: true, logoUrl: true, currency: true } },
      },
    });
  }

  async template(branchId: string) {
    const b = await this.branchInfo(branchId);
    return buildMenuWorkbook(
      [],
      { restaurantName: b.restaurant.name, example: true },
      (wb) =>
        addAddonSheets(wb, {
          groups: [
            {
              name: 'Extras',
              minSelect: 0,
              maxSelect: 3,
              options: [
                {
                  name: 'Extra cheese',
                  price: 40,
                  isDefault: false,
                  isActive: true,
                },
                {
                  name: 'Extra paneer',
                  price: 60,
                  isDefault: false,
                  isActive: true,
                },
              ],
            },
          ],
          links: [{ item: 'Paneer Tikka', group: 'Extras' }],
        }),
    );
  }

  async exportExcel(branchId: string) {
    const b = await this.branchInfo(branchId);
    const items = await this.prisma.menuItem.findMany({
      where: { branchId },
      orderBy: [
        { category: { sortOrder: 'asc' } },
        { sortOrder: 'asc' },
        { name: 'asc' },
      ],
      include: {
        category: { select: { name: true } },
        station: { select: { name: true } },
      },
    });
    const rows: MenuRow[] = items.map((i) => ({
      category: i.category.name,
      name: i.name,
      price: Number(i.price),
      halfPrice: num(i.halfPrice),
      variants: itemVariants(i.variants),
      taxRatePercent: Number(i.taxRatePercent),
      isVeg: i.isVeg,
      description: i.description,
      sku: i.sku,
      barcode: i.barcode,
      costPrice: num(i.costPrice),
      prepTimeMinutes: i.prepTimeMinutes,
      spiceLevel: i.spiceLevel,
      station: i.station?.name ?? null,
      isActive: i.isActive,
      isFavorite: i.isFavorite,
      sendToKitchen: i.sendToKitchen,
      counterSlip: i.counterSlip,
    }));
    const addons = await this.addonExport(branchId);
    return buildMenuWorkbook(
      rows,
      { restaurantName: b.restaurant.name },
      (wb) => addAddonSheets(wb, addons),
    );
  }

  private async addonExport(branchId: string): Promise<AddonExport> {
    const groups = await this.prisma.modifierGroup.findMany({
      where: { branchId, isActive: true },
      orderBy: { name: 'asc' },
      include: {
        modifiers: { orderBy: { sortOrder: 'asc' } },
        menuItems: {
          orderBy: { sortOrder: 'asc' },
          select: { menuItem: { select: { name: true } } },
        },
      },
    });
    return {
      groups: groups.map((g) => ({
        name: g.name,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        options: g.modifiers.map((m) => ({
          name: m.name,
          price: Number(m.priceAdjustment),
          isDefault: m.isDefault,
          isActive: m.isActive,
        })),
      })),
      links: groups.flatMap((g) =>
        g.menuItems.map((l) => ({ item: l.menuItem.name, group: g.name })),
      ),
    };
  }

  /** The guest-facing catalogue: active items in visible categories only. */
  async exportPdf(branchId: string) {
    const b = await this.branchInfo(branchId);
    const categories = await this.prisma.menuCategory.findMany({
      where: { branchId, isActive: true, showOnWebsite: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: {
            name: true,
            description: true,
            price: true,
            halfPrice: true,
            variants: true,
            isVeg: true,
          },
        },
      },
    });
    return buildCataloguePdf({
      restaurantName: b.restaurant.name,
      branchName: b.name,
      address: b.address,
      phone: b.phone,
      currency: b.restaurant.currency,
      logoPath: localUploadPath(b.restaurant.logoUrl),
      categories: categories.map((c) => ({
        name: c.name,
        items: c.items.map((i) => ({
          name: i.name,
          description: i.description,
          price: Number(i.price),
          halfPrice: num(i.halfPrice),
          variants: itemVariants(i.variants),
          isVeg: i.isVeg,
        })),
      })),
    });
  }

  async import(
    branchId: string,
    userId: string,
    file: { buffer: Buffer; originalname: string },
    apply: boolean,
  ): Promise<ImportResult> {
    let parsed: Awaited<ReturnType<typeof parseMenuFile>>;
    let addonRows: ParsedAddons;
    try {
      const wb = await loadWorkbook(file.buffer, file.originalname);
      addonRows = parseAddonSheets(wb);
      // A file with only the add-on sheets leaves the items alone.
      const hasMenu = wb.worksheets.some(
        (w) => w.name.trim().toLowerCase() === 'menu',
      );
      parsed =
        addonRows.present && !hasMenu
          ? { rows: [], errors: [] }
          : await parseMenuFile(file.buffer, file.originalname);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    if (!parsed.rows.length && !parsed.errors.length && !addonRows.present) {
      throw new BadRequestException(
        'The sheet has no items below the heading row.',
      );
    }

    const [categories, stations, items] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where: { branchId },
        select: { id: true, name: true, sortOrder: true },
      }),
      this.prisma.kitchenStation.findMany({
        where: { branchId },
        select: { id: true, name: true },
      }),
      this.prisma.menuItem.findMany({
        where: { branchId },
        select: {
          id: true,
          name: true,
          sku: true,
          categoryId: true,
          price: true,
        },
      }),
    ]);
    const plan = planMenuImport(parsed.rows, { categories, stations, items });
    const addonPlan = addonRows.present
      ? await this.planAddons(branchId, addonRows, items, plan)
      : null;
    const errors = [
      ...parsed.errors,
      ...(addonRows.present ? addonRows.errors : []),
      ...(addonPlan?.errors ?? []),
    ];

    const result: ImportResult = {
      applied: false,
      categoriesCreated: plan.newCategories.map((c) => c.name),
      stationsCreated: plan.newStations,
      itemsCreated: plan.creates.length,
      itemsUpdated: plan.updates.length,
      errors,
      addons: addonPlan && {
        groupsCreated: addonPlan.newGroups.length,
        groupsUpdated: addonPlan.groupUpdates.length,
        optionsCreated:
          addonPlan.newOptions.length +
          addonPlan.newGroups.reduce((n, g) => n + g.options.length, 0),
        optionsUpdated: addonPlan.optionUpdates.length,
        linksCreated: addonPlan.links.length,
      },
      sample: [
        ...plan.creates.map((c) => ({
          row: c.row,
          action: 'add' as const,
          category: c.category,
          name: c.data.name,
          price: c.data.price,
        })),
        ...plan.updates.map((u) => ({
          row: u.row,
          action: 'update' as const,
          category: u.category,
          name: u.data.name ?? '',
          price: u.data.price,
        })),
      ]
        .sort((a, b) => a.row - b.row)
        .slice(0, 50),
    };
    // All or nothing: a file with mistakes is fixed and uploaded again.
    const addonChanges =
      !!addonPlan &&
      addonPlan.newGroups.length +
        addonPlan.groupUpdates.length +
        addonPlan.newOptions.length +
        addonPlan.optionUpdates.length +
        addonPlan.links.length >
        0;
    if (
      !apply ||
      errors.length ||
      (!plan.creates.length && !plan.updates.length && !addonChanges)
    ) {
      return result;
    }

    await this.apply(branchId, plan, categories, stations, addonPlan);
    // Prices are what owners look for in the audit log (see updateItem).
    const before = new Map(items.map((i) => [i.id, i]));
    const priceChanges = plan.updates
      .filter(
        (u) =>
          u.data.price !== undefined &&
          u.data.price !== Number(before.get(u.id)!.price),
      )
      .map((u) => ({
        name: before.get(u.id)!.name,
        priceBefore: Number(before.get(u.id)!.price),
        priceAfter: u.data.price,
      }));
    await this.audit.record({
      userId,
      action: 'menu.imported',
      entity: 'MenuItem',
      metadata: {
        file: file.originalname,
        itemsCreated: plan.creates.length,
        itemsUpdated: plan.updates.length,
        categoriesCreated: result.categoriesCreated,
        addons: result.addons,
        priceChanges,
      },
    });
    return { ...result, applied: true };
  }

  /** What the add-on sheets would change; items new in this file get placeholder ids. */
  private async planAddons(
    branchId: string,
    rows: ParsedAddons,
    items: { id: string; name: string }[],
    plan: ImportPlan,
  ): Promise<AddonPlan> {
    const [groups, links] = await Promise.all([
      this.prisma.modifierGroup.findMany({
        where: { branchId },
        include: {
          modifiers: true,
          menuItems: { select: { menuItemId: true } },
        },
      }),
      this.prisma.menuItemModifierGroup.groupBy({
        by: ['menuItemId'],
        where: { menuItem: { branchId } },
        _max: { sortOrder: true },
      }),
    ]);
    const itemsByName = new Map<string, string[]>();
    const add = (name: string, id: string) => {
      const k = addonKey(name);
      itemsByName.set(k, [...(itemsByName.get(k) ?? []), id]);
    };
    for (const i of items) add(i.name, i.id);
    for (const c of plan.creates) add(c.data.name, `${NEW_ITEM}${c.row}`);
    return planAddonImport(rows, {
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        isActive: g.isActive,
        modifiers: g.modifiers.map((m) => ({
          id: m.id,
          name: m.name,
          priceAdjustment: Number(m.priceAdjustment),
          isDefault: m.isDefault,
          isActive: m.isActive,
          sortOrder: m.sortOrder,
        })),
        itemIds: g.menuItems.map((l) => l.menuItemId),
      })),
      itemsByName,
      nextLinkSort: new Map(
        links.map((l) => [l.menuItemId, (l._max.sortOrder ?? -1) + 1]),
      ),
    });
  }

  private async apply(
    branchId: string,
    plan: ImportPlan,
    categories: { id: string; name: string }[],
    stations: { id: string; name: string }[],
    addons: AddonPlan | null,
  ) {
    const k = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
    await this.prisma.$transaction(
      async (tx) => {
        const catId = new Map(categories.map((c) => [k(c.name), c.id]));
        const stationId = new Map(stations.map((s) => [k(s.name), s.id]));
        for (const c of plan.newCategories) {
          const created = await tx.menuCategory.create({
            data: { branchId, name: c.name, sortOrder: c.sortOrder },
          });
          catId.set(k(c.name), created.id);
        }
        for (const name of plan.newStations) {
          const created = await tx.kitchenStation.create({
            data: { branchId, name },
          });
          stationId.set(k(name), created.id);
        }
        const station = (name?: string) =>
          name ? stationId.get(k(name)) : undefined;

        const newItemId = new Map<string, string>();
        // New items keep the sheet's order within their category.
        const sortBase = new Map<string, number>();
        for (const c of plan.creates) {
          const categoryId = catId.get(k(c.category))!;
          if (!sortBase.has(categoryId)) {
            const max = await tx.menuItem.aggregate({
              where: { categoryId },
              _max: { sortOrder: true },
            });
            sortBase.set(categoryId, (max._max.sortOrder ?? -1) + 1);
          }
          const sortOrder = sortBase.get(categoryId)!;
          sortBase.set(categoryId, sortOrder + 1);
          const created = await tx.menuItem.create({
            data: {
              ...c.data,
              branchId,
              categoryId,
              stationId: station(c.station) ?? null,
              sortOrder,
            },
            select: { id: true },
          });
          newItemId.set(`${NEW_ITEM}${c.row}`, created.id);
        }
        for (const u of plan.updates) {
          await tx.menuItem.update({
            where: { id: u.id },
            data: {
              ...u.data,
              categoryId: catId.get(k(u.category))!,
              ...(u.station ? { stationId: station(u.station) } : {}),
            },
          });
        }
        if (addons) await this.applyAddons(tx, branchId, addons, newItemId);
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  }

  private async applyAddons(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    branchId: string,
    plan: AddonPlan,
    newItemId: Map<string, string>,
  ) {
    const groupId = new Map<string, string>();
    for (const g of plan.newGroups) {
      const created = await tx.modifierGroup.create({
        data: {
          branchId,
          name: g.name,
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          isRequired: g.minSelect > 0,
          modifiers: { create: g.options },
        },
        select: { id: true },
      });
      groupId.set(addonKey(g.name), created.id);
    }
    for (const u of plan.groupUpdates) {
      await tx.modifierGroup.update({
        where: { id: u.id },
        data: {
          ...u.data,
          ...(u.data.minSelect !== undefined
            ? { isRequired: u.data.minSelect > 0 }
            : {}),
        },
      });
    }
    if (plan.newOptions.length) {
      await tx.modifier.createMany({ data: plan.newOptions });
    }
    for (const o of plan.optionUpdates) {
      await tx.modifier.update({ where: { id: o.id }, data: o.data });
    }
    const links = plan.links.map((l) => ({
      menuItemId: l.menuItemId.startsWith(NEW_ITEM)
        ? newItemId.get(l.menuItemId)!
        : l.menuItemId,
      modifierGroupId: l.groupId ?? groupId.get(addonKey(l.groupName!))!,
      sortOrder: l.sortOrder,
    }));
    if (links.length) {
      await tx.menuItemModifierGroup.createMany({
        data: links,
        skipDuplicates: true,
      });
    }
  }
}
