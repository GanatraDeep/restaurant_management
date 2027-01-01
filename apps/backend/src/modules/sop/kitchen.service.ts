import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  checklistTemplateSchema,
  complianceSchema,
  cleanChannelPrices,
  dishCost,
  ltext,
  playbookSchema,
  prepCosts,
  priceFor,
  sopBundleSchema,
  type KitchenGuideDto,
  type KitchenLogDto,
  type LText,
  type SessionUser,
  type SopBundle,
  type SopCategoryDto,
  type SopChannelPrice,
  type SopCostPatchDto,
  type SopCostSettingsDto,
  type SopIngredient,
  type SopPhotoDto,
  type VendorDto,
} from '@nodedr-restaurant/types';
import { saveDataUrlImage } from '../../common/upload/image-upload.config';
import { pushDishPrice } from './menu-link.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { STARTER_CATEGORIES, STARTER_GUIDES } from './sop-library';
import { extractFromHtml, mapLegacyDish } from './sop-import';
import { SopService, dishAccess } from './sop.service';

const json = (v: unknown) => v as Prisma.InputJsonValue;
/** A starter item without its library key. */
const withoutKey = <T extends { key: string }>(v: T): Omit<T, 'key'> => {
  const out: Partial<T> = { ...v };
  delete out.key;
  return out as Omit<T, 'key'>;
};
/** Text from an imported file's field (only strings and numbers count). */
const textOf = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : '';
const ltOrNull = (
  v: { en?: string; hi?: string; gu?: string; mr?: string } | undefined,
) => (v?.en || v?.hi || v?.gu || v?.mr ? json(v) : Prisma.DbNull);

/**
 * RasoiOS, the rest of the kitchen: Dish Library sections, food costing,
 * guides (cleaning, storage, hygiene, party list), logs (oil change, items in
 * and out), the vendor directory, the photo log, and importing a kitchen.
 */
@Injectable()
export class KitchenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sops: SopService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------ Categories

  async listCategories(restaurantId: string, user: SessionUser) {
    const access = dishAccess(user);
    const cats = await this.prisma.sopCategory.findMany({
      where: {
        restaurantId,
        ...(access.hidden ? {} : { staffVisible: true }),
        ...(access.cats.length ? { id: { in: access.cats } } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { sops: { where: { isArchived: false } } } },
      },
    });
    return cats.map(({ _count, ...c }) => ({ ...c, dishCount: _count.sops }));
  }

  private categoryData(dto: SopCategoryDto) {
    return {
      name: json(dto.name),
      code: dto.code?.toUpperCase() || null,
      color: dto.color || null,
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.staffVisible !== undefined
        ? { staffVisible: dto.staffVisible }
        : {}),
    };
  }

  async createCategory(restaurantId: string, dto: SopCategoryDto) {
    const last = await this.prisma.sopCategory.aggregate({
      where: { restaurantId },
      _max: { sortOrder: true },
    });
    return this.prisma.sopCategory.create({
      data: {
        restaurantId,
        ...this.categoryData(dto),
        sortOrder: dto.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
      },
    });
  }

  async updateCategory(restaurantId: string, id: string, dto: SopCategoryDto) {
    const { count } = await this.prisma.sopCategory.updateMany({
      where: { id, restaurantId },
      data: this.categoryData(dto),
    });
    if (!count) throw new NotFoundException('Section not found');
    return { ok: true };
  }

  /** Its dishes stay, under "Other". */
  async deleteCategory(restaurantId: string, id: string) {
    const { count } = await this.prisma.sopCategory.deleteMany({
      where: { id, restaurantId },
    });
    if (!count) throw new NotFoundException('Section not found');
    return { ok: true };
  }

  async importStarterCategories(restaurantId: string) {
    const have = new Set(
      (
        await this.prisma.sopCategory.findMany({
          where: { restaurantId },
          select: { name: true },
        })
      ).map((c) => (c.name as LText).en.toLowerCase()),
    );
    const todo = STARTER_CATEGORIES.filter(
      (c) => !have.has(c.name.en.toLowerCase()),
    );
    for (const c of todo)
      await this.createCategory(restaurantId, withoutKey(c));
    return { added: todo.length };
  }

  // --------------------------------------------------------------- Costing

  async costSettings(restaurantId: string) {
    const r = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: { sopFoodCostTarget: true, sopChannels: true },
    });
    const channels =
      (r.sopChannels as { name: string; commissionPct: number }[]) ?? [];
    return {
      foodCostTarget: r.sopFoodCostTarget,
      // Sensible starting point for a cloud kitchen; owners change it.
      channels: channels.length
        ? channels
        : [
            { name: 'Own / dine-in', commissionPct: 0 },
            { name: 'Zomato', commissionPct: 25 },
            { name: 'Swiggy', commissionPct: 25 },
          ],
    };
  }

  async saveCostSettings(restaurantId: string, dto: SopCostSettingsDto) {
    await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        sopFoodCostTarget: Math.round(dto.foodCostTarget),
        sopChannels: json(dto.channels),
      },
    });
    return this.costSettings(restaurantId);
  }

  /**
   * Saves only the costing bits of a dish — rates, exact amounts, waste, the
   * cost of accompaniments / packaging and other costs. Not a new recipe
   * version: the method staff follow hasn't changed.
   */
  async patchCost(restaurantId: string, id: string, dto: SopCostPatchDto) {
    const sop = await this.prisma.sop.findFirst({
      where: { id, restaurantId },
    });
    if (!sop) throw new NotFoundException('Dish not found');
    type Line = Record<string, unknown>;
    const ingredients = [...((sop.ingredients as Line[]) ?? [])];
    for (const p of dto.ingredients) {
      if (!ingredients[p.index]) continue;
      const next = { ...ingredients[p.index] };
      for (const k of [
        'costQty',
        'costUnit',
        'rate',
        'wastePct',
        'prepId',
      ] as const) {
        if (p[k] !== undefined) next[k] = p[k];
      }
      ingredients[p.index] = next;
    }
    const withCost = (
      lines: Line[],
      patches: { index: number; cost: number | null }[],
    ) => {
      const out = [...lines];
      for (const p of patches)
        if (out[p.index]) out[p.index] = { ...out[p.index], cost: p.cost };
      return out;
    };
    const accompaniments = withCost(
      (sop.accompaniments as Line[]) ?? [],
      dto.accompaniments,
    );
    const packaging = withCost((sop.packaging as Line[]) ?? [], dto.packaging);
    const costExtras = dto.costExtras ?? (sop.costExtras as Line[]);
    const updated = await this.prisma.sop.update({
      where: { id },
      data: {
        ingredients: json(ingredients),
        accompaniments: json(accompaniments),
        packaging: json(packaging),
        costExtras: json(costExtras),
        ...(dto.menuPrice !== undefined ? { menuPrice: dto.menuPrice } : {}),
        ...(dto.channelPrices !== undefined
          ? { channelPrices: json(cleanChannelPrices(dto.channelPrices)) }
          : {}),
        ...(dto.soldPerMonth !== undefined
          ? { soldPerMonth: dto.soldPerMonth }
          : {}),
      },
    });
    await pushDishPrice(this.prisma, id, sop.menuPrice, updated.menuPrice);
    return { ...updated, cost: dishCost(updated) };
  }

  /** Every dish: menu price, cost to make, food cost %, margin per channel. */
  async costOverview(restaurantId: string) {
    const [settings, sops] = await Promise.all([
      this.costSettings(restaurantId),
      this.prisma.sop.findMany({
        where: { restaurantId, isArchived: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          title: true,
          categoryId: true,
          variants: true,
          menuPrice: true,
          channelPrices: true,
          soldPerMonth: true,
          ingredients: true,
          accompaniments: true,
          packaging: true,
          costExtras: true,
          isPrep: true,
          batchQty: true,
          batchUnit: true,
          batchPortions: true,
        },
      }),
    ]);
    const prepCost = prepCosts(sops);
    const usedBy = (id: string) =>
      sops.filter((d) =>
        ((d.ingredients as SopIngredient[]) ?? []).some(
          (i) => i?.prepId === id,
        ),
      ).length;
    return {
      settings,
      // Prep recipes (misos) are costed per batch / kg / portion, not sold.
      preps: sops
        .filter((s) => s.isPrep)
        .map((s) => ({
          id: s.id,
          title: s.title,
          categoryId: s.categoryId,
          batchQty: s.batchQty,
          batchUnit: s.batchUnit,
          batchPortions: s.batchPortions,
          cost: prepCost.get(s.id) ?? null,
          usedIn: usedBy(s.id),
        })),
      dishes: sops
        .filter((s) => !s.isPrep)
        .map((s) => {
          const price = s.menuPrice === null ? null : Number(s.menuPrice);
          const variants = ['', ...s.variants];
          const own = cleanChannelPrices(
            (s.channelPrices as SopChannelPrice[]) ?? [],
          );
          const pct = (cost: number | null, p: number | null) =>
            p && cost !== null ? Math.round((cost / p) * 1000) / 10 : null;
          return {
            id: s.id,
            title: s.title,
            categoryId: s.categoryId,
            menuPrice: price,
            channelPrices: own,
            soldPerMonth: s.soldPerMonth,
            variants: variants.map((v) => {
              const cost = dishCost(s, v);
              // The version's own menu price (e.g. Jain ₹650 against ₹550).
              const vPrice = priceFor(s, '', v);
              return {
                variant: v,
                ...cost,
                price: vPrice,
                foodCostPct: pct(cost.total, vPrice),
                channels: settings.channels.map((c) => {
                  const p = priceFor(s, c.name, v);
                  return {
                    name: c.name,
                    price: p,
                    // Whether this channel has a price of its own.
                    own: own.some(
                      (x) => x.channel.toLowerCase() === c.name.toLowerCase(),
                    ),
                    foodCostPct: pct(cost.total, p),
                    contribution:
                      p && cost.total !== null
                        ? Math.round(
                            (p * (1 - c.commissionPct / 100) - cost.total) *
                              100,
                          ) / 100
                        : null,
                  };
                }),
              };
            }),
          };
        }),
    };
  }

  // ---------------------------------------------------------------- Guides

  listGuides(restaurantId: string, section?: string, allowed?: string[]) {
    return this.prisma.kitchenGuide.findMany({
      where: {
        restaurantId,
        ...(section ? { section } : {}),
        ...(allowed ? { section: section ?? { in: allowed } } : {}),
      },
      orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** Which section a page is in (for the access check). */
  async guideSection(restaurantId: string, id: string) {
    const g = await this.prisma.kitchenGuide.findFirst({
      where: { id, restaurantId },
      select: { section: true },
    });
    if (!g) throw new NotFoundException('Page not found');
    return g.section;
  }

  private guideData(dto: KitchenGuideDto) {
    return {
      section: dto.section,
      kind: dto.kind,
      title: json(dto.title),
      color: dto.color || null,
      frequency: ltOrNull(dto.frequency),
      target: ltOrNull(dto.target),
      featured: !!dto.featured,
      points: json(dto.points),
      rows: json(dto.rows),
      groups: json(dto.groups),
      doList: json(dto.doList),
      dontList: json(dto.dontList),
      logKind: dto.kind === 'LOG' ? dto.logKind || 'OIL' : null,
      photos: json(dto.photos),
    };
  }

  async createGuide(
    restaurantId: string,
    user: SessionUser,
    dto: KitchenGuideDto,
    starterKey?: string,
  ) {
    const last = await this.prisma.kitchenGuide.aggregate({
      where: { restaurantId, section: dto.section },
      _max: { sortOrder: true },
    });
    return this.prisma.kitchenGuide.create({
      data: {
        restaurantId,
        ...this.guideData(dto),
        sortOrder: dto.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
        starterKey: starterKey ?? null,
        updatedByName: user.name,
      },
    });
  }

  async updateGuide(
    restaurantId: string,
    user: SessionUser,
    id: string,
    dto: KitchenGuideDto,
  ) {
    const g = await this.prisma.kitchenGuide.findFirst({
      where: { id, restaurantId },
    });
    if (!g) throw new NotFoundException('Page not found');
    return this.prisma.kitchenGuide.update({
      where: { id },
      data: {
        ...this.guideData(dto),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        updatedByName: user.name,
      },
    });
  }

  async deleteGuide(restaurantId: string, id: string) {
    const { count } = await this.prisma.kitchenGuide.deleteMany({
      where: { id, restaurantId },
    });
    if (!count) throw new NotFoundException('Page not found');
    return { ok: true };
  }

  /** Copies the starter pages (all, or one section) the restaurant doesn't have yet. */
  async importStarterGuides(
    restaurantId: string,
    user: SessionUser,
    section?: string,
  ) {
    const have = new Set(
      (
        await this.prisma.kitchenGuide.findMany({
          where: { restaurantId },
          select: { starterKey: true, title: true, section: true },
        })
      ).flatMap((g) => [
        g.starterKey,
        `${g.section}:${(g.title as LText).en.toLowerCase()}`,
      ]),
    );
    const todo = STARTER_GUIDES.filter(
      (g) =>
        (!section || g.section === section) &&
        !have.has(g.key) &&
        !have.has(`${g.section}:${g.title.en.toLowerCase()}`),
    );
    for (const { key, ...g } of todo)
      await this.createGuide(restaurantId, user, g, key);
    return { added: todo.length };
  }

  // ------------------------------------------------------------------ Logs

  listLogs(branchId: string, kind: string, days = 30) {
    const since = new Date(
      Date.now() - Math.min(Math.max(days, 1), 365) * 86_400_000,
    );
    return this.prisma.kitchenLog.findMany({
      where: { branchId, kind, at: { gte: since } },
      orderBy: { at: 'desc' },
      take: 300,
    });
  }

  addLog(branchId: string, user: SessionUser, dto: KitchenLogDto) {
    if (dto.kind !== 'OIL' && !dto.item)
      throw new BadRequestException('Enter the item');
    // Late entries are fine (a change logged the next day), the future is not.
    const at = dto.at ? new Date(dto.at) : new Date();
    if (at.getTime() > Date.now() + 5 * 60_000)
      throw new BadRequestException('The date can’t be in the future');
    if (at.getTime() < Date.now() - 31 * 86_400_000)
      throw new BadRequestException('Only the last 31 days can be logged');
    return this.prisma.kitchenLog.create({
      data: {
        branchId,
        kind: dto.kind,
        at,
        item: dto.item || null,
        qty: dto.qty || null,
        note: dto.note || null,
        byName: user.name,
      },
    });
  }

  /** Staff can't rewrite history: only managers delete a log line. */
  async deleteLog(branchId: string, id: string) {
    const { count } = await this.prisma.kitchenLog.deleteMany({
      where: { id, branchId },
    });
    if (!count) throw new NotFoundException('Not found');
    return { ok: true };
  }

  // ------------------------------------------------------------- Directory

  listVendors(restaurantId: string) {
    return this.prisma.vendor.findMany({
      where: { restaurantId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  private vendorData(dto: VendorDto) {
    return {
      category: dto.category,
      name: dto.name,
      contactPerson: dto.contactPerson || null,
      phone: dto.phone || null,
      altPhone: dto.altPhone || null,
      website: dto.website || null,
      notes: dto.notes || null,
      photoUrl: dto.photoUrl || null,
    };
  }

  createVendor(restaurantId: string, dto: VendorDto) {
    return this.prisma.vendor.create({
      data: { restaurantId, ...this.vendorData(dto) },
    });
  }

  async updateVendor(restaurantId: string, id: string, dto: VendorDto) {
    const { count } = await this.prisma.vendor.updateMany({
      where: { id, restaurantId },
      data: this.vendorData(dto),
    });
    if (!count) throw new NotFoundException('Vendor not found');
    return { ok: true };
  }

  async deleteVendor(restaurantId: string, id: string) {
    const { count } = await this.prisma.vendor.deleteMany({
      where: { id, restaurantId },
    });
    if (!count) throw new NotFoundException('Vendor not found');
    return { ok: true };
  }

  // ------------------------------------------------------------- Photo log

  async addPhoto(
    restaurantId: string,
    branchId: string | null,
    user: SessionUser,
    sopId: string,
    dto: SopPhotoDto,
  ) {
    const sop = await this.prisma.sop.findFirst({
      where: { id: sopId, restaurantId },
      select: { id: true, title: true },
    });
    if (!sop) throw new NotFoundException('Dish not found');
    if (!dto.url.startsWith('/api/uploads/'))
      throw new BadRequestException('Upload the photo first');
    const photo = await this.prisma.sopPhoto.create({
      data: {
        sopId,
        branchId,
        variant: dto.variant || null,
        url: dto.url,
        note: dto.note || null,
        byName: user.name,
      },
    });
    if (branchId) {
      await this.notifications
        .notifyByPermission(branchId, 'sop.manage', {
          type: 'sop.photo',
          title: `Plated photo: ${ltext(sop.title as LText, 'en')}`,
          body: `${user.name} sent a photo${dto.variant ? ` (${dto.variant.toLowerCase()})` : ''} — see the photo log.`,
          entity: 'Sop',
          entityId: sop.id,
        })
        .catch(() => undefined);
    }
    return photo;
  }

  listPhotos(restaurantId: string, sopId?: string) {
    return this.prisma.sopPhoto.findMany({
      where: { sop: { restaurantId }, ...(sopId ? { sopId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { sop: { select: { id: true, title: true } } },
    });
  }

  async deletePhoto(restaurantId: string, id: string) {
    const { count } = await this.prisma.sopPhoto.deleteMany({
      where: { id, sop: { restaurantId } },
    });
    if (!count) throw new NotFoundException('Photo not found');
    return { ok: true };
  }

  // ---------------------------------------------------------------- Import

  /**
   * Imports a RasoiOS bundle (JSON) or a Kitchen SOP HTML file. Safe to run
   * again: dishes, sections and pages that already exist (same name) are
   * skipped, so nothing is duplicated.
   */
  async importFile(
    restaurantId: string,
    branchId: string | null,
    user: SessionUser,
    name: string,
    buf: Buffer,
  ) {
    const text = buf.toString('utf8');
    let bundle: SopBundle;
    if (/\.html?$/i.test(name) || /^\s*</.test(text)) {
      let extracted: ReturnType<typeof extractFromHtml>;
      try {
        extracted = extractFromHtml(text);
      } catch (e) {
        throw new BadRequestException((e as Error).message);
      }
      bundle = sopBundleSchema.parse({
        format: 'rasoios-bundle',
        version: 1,
        categories: extracted.categories.map((c, i) => ({
          key: textOf(c.id),
          name: {
            en: textOf(c.name),
            ...(c.name_hi ? { hi: textOf(c.name_hi) } : {}),
          },
          code: c.code ? textOf(c.code).slice(0, 6) : undefined,
          color: ['maroon', 'teal', 'lavender', 'sage', 'peach', 'gold'][i % 6],
          sortOrder: i,
        })),
        legacyDishes: extracted.dishes,
      });
    } else {
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        throw new BadRequestException(
          'This is not a RasoiOS bundle (.json) or Kitchen SOP file (.html)',
        );
      }
      const parsed = sopBundleSchema.safeParse(raw);
      if (!parsed.success) {
        const i = parsed.error.issues[0];
        throw new BadRequestException(
          `Bundle: ${i.path.join('.')}: ${i.message}`,
        );
      }
      bundle = parsed.data;
    }
    return this.importBundle(restaurantId, branchId, user, bundle);
  }

  private async importBundle(
    restaurantId: string,
    branchId: string | null,
    user: SessionUser,
    b: SopBundle,
  ) {
    const result = {
      categories: 0,
      dishes: 0,
      skipped: 0,
      photos: 0,
      guides: 0,
      playbooks: 0,
      checklists: 0,
      compliance: 0,
      vendors: 0,
      errors: [] as string[],
    };
    const saved = new Map<string, string | null>();
    const photo = (value: string): string | null => {
      if (saved.has(value)) return saved.get(value)!;
      let url: string | null = null;
      const data = value.startsWith('img:') ? b.images[value.slice(4)] : value;
      if (data?.startsWith('data:')) {
        url = saveDataUrlImage(data);
        if (url) result.photos++;
      } else if (value.startsWith('/api/uploads/') || /^https:\/\//.test(value))
        url = value.slice(0, 300);
      saved.set(value, url);
      return url;
    };

    // Sections: matched by name so a second import reuses them.
    const cats = await this.prisma.sopCategory.findMany({
      where: { restaurantId },
      select: { id: true, name: true },
    });
    const byName = new Map(
      cats.map((c) => [(c.name as LText).en.toLowerCase(), c.id]),
    );
    const byKey = new Map<string, string>();
    for (const { key, ...c } of b.categories) {
      let id = byName.get(c.name.en.toLowerCase());
      if (!id) {
        id = (await this.createCategory(restaurantId, c)).id;
        byName.set(c.name.en.toLowerCase(), id);
        result.categories++;
      }
      byKey.set(key, id);
    }

    const existing = new Set(
      (
        await this.prisma.sop.findMany({
          where: { restaurantId, isArchived: false },
          select: { title: true },
        })
      ).map((s) => (s.title as LText).en.toLowerCase()),
    );
    let order = 0;
    for (const d of b.legacyDishes) {
      const title = textOf(d.name).trim().toLowerCase();
      if (!title) continue;
      if (existing.has(title)) {
        result.skipped++;
        continue;
      }
      try {
        const dto = mapLegacyDish(d, {
          categoryId: (k) => byKey.get(k) ?? null,
          photo,
        });
        const created = await this.sops.createSop(restaurantId, user, dto);
        await this.prisma.sop.update({
          where: { id: created.id },
          data: { sortOrder: order++ },
        });
        existing.add(title);
        result.dishes++;
      } catch (e) {
        result.errors.push(
          `${textOf(d.name)}: ${(e as Error).message.slice(0, 160)}`,
        );
      }
    }

    const guides = await this.prisma.kitchenGuide.findMany({
      where: { restaurantId },
      select: { section: true, title: true },
    });
    const haveGuide = new Set(
      guides.map((g) => `${g.section}:${(g.title as LText).en.toLowerCase()}`),
    );
    for (const g of b.guides) {
      if (haveGuide.has(`${g.section}:${g.title.en.toLowerCase()}`)) continue;
      await this.createGuide(restaurantId, user, {
        ...g,
        photos: g.photos.map(photo).filter((u): u is string => !!u),
      });
      result.guides++;
    }

    const playbooks = await this.prisma.playbook.findMany({
      where: { restaurantId },
      select: { channel: true },
    });
    const haveChannel = new Set(playbooks.map((p) => p.channel));
    for (const p of b.playbooks) {
      if (haveChannel.has(p.channel)) continue;
      await this.sops.createPlaybook(
        restaurantId,
        playbookSchema.parse({
          ...p,
          sections: p.sections.map((s) => ({
            ...s,
            photos: (s.photos ?? []).map(photo).filter((u): u is string => !!u),
          })),
        }),
      );
      haveChannel.add(p.channel);
      result.playbooks++;
    }

    if (branchId) {
      const templates = await this.prisma.checklistTemplate.findMany({
        where: { branchId },
        select: { name: true },
      });
      const haveTpl = new Set(
        templates.map((t) => (t.name as LText).en.toLowerCase()),
      );
      for (const c of b.checklists) {
        if (haveTpl.has(c.name.en.toLowerCase())) continue;
        await this.sops.createTemplate(
          branchId,
          checklistTemplateSchema.parse(c),
        );
        result.checklists++;
      }
      const items = await this.prisma.complianceItem.findMany({
        where: { branchId, isActive: true },
        select: { name: true },
      });
      const haveItem = new Set(items.map((i) => i.name.toLowerCase()));
      for (const c of b.compliance) {
        if (haveItem.has(c.name.toLowerCase())) continue;
        await this.sops.createCompliance(branchId, complianceSchema.parse(c));
        result.compliance++;
      }
    }

    const vendors = await this.prisma.vendor.findMany({
      where: { restaurantId },
      select: { name: true },
    });
    const haveVendor = new Set(vendors.map((v) => v.name.toLowerCase()));
    for (const v of b.vendors) {
      if (haveVendor.has(v.name.toLowerCase())) continue;
      await this.createVendor(restaurantId, {
        ...v,
        photoUrl: v.photoUrl ? photo(v.photoUrl) : null,
      });
      result.vendors++;
    }
    return result;
  }

  /** Text of a guide for a quick search across the kitchen pages. */
  static guideText(g: { title: unknown }, lang = 'en') {
    return ltext(g.title as LText, lang);
  }
}
