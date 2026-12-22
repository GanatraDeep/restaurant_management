import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { dishCost } from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { planLinks, usualTax, type LinkDish, type LinkItem } from './menu-link';

type Title = Record<string, string | undefined>;
const titleOf = (t: unknown): string => {
  const o = (t ?? {}) as Title;
  return (o.en || Object.values(o).find(Boolean) || '').trim();
};
const money = (v: unknown) =>
  v === null || v === undefined ? null : Number(v);

/**
 * Rasoi OS: the Dish Library and the POS menu are one list. A menu item can
 * point at its dish (MenuItem.sopId), one item per dish per branch. The
 * dish's menu price is then the item's price, and its cost to make is the
 * item's cost price (reports' margins).
 */
@Injectable()
export class MenuLinkService {
  constructor(private readonly prisma: PrismaService) {}

  private async load(restaurantId: string, branchId: string) {
    const [sops, items] = await Promise.all([
      this.prisma.sop.findMany({
        where: { restaurantId, isArchived: false, isPrep: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          title: true,
          menuPrice: true,
          coverUrl: true,
          variants: true,
          description: true,
          ingredients: true,
          accompaniments: true,
          packaging: true,
          costExtras: true,
          sopCategory: { select: { name: true, sortOrder: true } },
        },
      }),
      this.prisma.menuItem.findMany({
        where: { branchId },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          price: true,
          sopId: true,
          isActive: true,
          taxRatePercent: true,
          category: { select: { name: true } },
        },
      }),
    ]);
    const dishes: (LinkDish & { sop: (typeof sops)[number] })[] = sops.map(
      (s) => ({
        id: s.id,
        name: titleOf(s.title),
        names: Object.values((s.title ?? {}) as Title).filter(
          (v): v is string => !!v,
        ),
        menuPrice: money(s.menuPrice),
        cost: dishCost(s).total,
        categoryName: s.sopCategory ? titleOf(s.sopCategory.name) : null,
        sop: s,
      }),
    );
    const linkItems: LinkItem[] = items.map((i) => ({
      id: i.id,
      name: i.name,
      price: Number(i.price),
      sopId: i.sopId,
    }));
    return { dishes, items, linkItems };
  }

  /** Every dish with its item in this branch (or a same-named one to link), and the branch's unlinked items. */
  async overview(restaurantId: string, branchId: string) {
    const { dishes, items, linkItems } = await this.load(
      restaurantId,
      branchId,
    );
    const steps = planLinks(dishes, linkItems, false);
    return {
      dishes: dishes.map((d) => {
        const item = items.find((i) => i.sopId === d.id);
        const s = steps.find((x) => x.dishId === d.id && x.kind === 'link');
        return {
          id: d.id,
          title: d.sop.title,
          menuPrice: d.menuPrice,
          cost: d.cost,
          item: item
            ? {
                id: item.id,
                name: item.name,
                price: Number(item.price),
                isActive: item.isActive,
              }
            : null,
          suggestion:
            s && s.kind === 'link' ? { id: s.itemId, name: s.itemName } : null,
        };
      }),
      items: items.map((i) => ({
        id: i.id,
        name: i.name,
        price: Number(i.price),
        category: i.category.name,
        sopId: i.sopId,
      })),
    };
  }

  /** What "Link to POS menu" would do (preview), or does it (`apply`). */
  async sync(
    restaurantId: string,
    branchId: string,
    opts: { create: boolean; apply: boolean; veg?: Record<string, boolean> },
  ) {
    const { dishes, items, linkItems } = await this.load(
      restaurantId,
      branchId,
    );
    const steps = planLinks(dishes, linkItems, opts.create);
    const tax = usualTax(items.map((i) => Number(i.taxRatePercent)));
    const dishOf = (id: string) => dishes.find((d) => d.id === id)!;
    const view = steps.map((s) => ({
      ...s,
      // Linking: the item takes the dish's menu price (or the dish the item's, when it has none).
      ...(s.kind === 'link'
        ? {
            itemPrice: linkItems.find((i) => i.id === s.itemId)!.price,
            dishPrice: dishOf(s.dishId).menuPrice,
          }
        : {}),
      ...(s.kind === 'add' && opts.veg && s.dishId in opts.veg
        ? { isVeg: !!opts.veg[s.dishId] }
        : {}),
      title: dishOf(s.dishId).sop.title,
    }));
    if (!opts.apply) return { steps: view, tax };

    await this.prisma.$transaction(async (tx) => {
      const cats = await tx.menuCategory.findMany({
        where: { branchId },
        select: { id: true, name: true, sortOrder: true },
      });
      let nextSort = cats.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 1;
      let nextItemSort = 0;
      const categoryId = async (name: string) => {
        const hit = cats.find(
          (c) => c.name.trim().toLowerCase() === name.toLowerCase(),
        );
        if (hit) return hit.id;
        const created = await tx.menuCategory.create({
          data: { branchId, name, sortOrder: nextSort++ },
        });
        cats.push(created);
        return created.id;
      };
      for (const s of view) {
        const d = dishOf(s.dishId);
        const cost = d.cost === null ? undefined : d.cost;
        if (s.kind === 'link') {
          const item = await tx.menuItem.update({
            where: { id: s.itemId },
            data: {
              sopId: d.id,
              ...(cost !== undefined ? { costPrice: cost } : {}),
              ...(d.menuPrice !== null ? { price: d.menuPrice } : {}),
            },
          });
          if (d.menuPrice === null)
            await tx.sop.update({
              where: { id: d.id },
              data: { menuPrice: item.price },
            });
        } else if (s.kind === 'price')
          await tx.menuItem.update({
            where: { id: s.itemId },
            data: {
              price: s.to,
              ...(cost !== undefined ? { costPrice: cost } : {}),
            },
          });
        else if (s.kind === 'add')
          await tx.menuItem.create({
            data: {
              branchId,
              categoryId: await categoryId(s.category),
              sopId: d.id,
              name: d.name.slice(0, 120),
              description: titleOf(d.sop.description) || null,
              imageUrl: d.sop.coverUrl,
              price: s.price,
              costPrice: cost ?? null,
              taxRatePercent: tax,
              isVeg: s.isVeg,
              isJain: d.sop.variants.includes('JAIN'),
              sortOrder: nextItemSort++,
            },
          });
      }
    });
    return {
      steps: view,
      tax,
      done: {
        linked: view.filter((s) => s.kind === 'link').length,
        added: view.filter((s) => s.kind === 'add').length,
        prices: view.filter((s) => s.kind === 'price').length,
      },
    };
  }

  /** Link one dish to one item of the branch (null = unlink the dish there). */
  async link(
    restaurantId: string,
    branchId: string,
    sopId: string,
    menuItemId: string | null,
  ) {
    const sop = await this.prisma.sop.findFirst({
      where: { id: sopId, restaurantId },
      select: {
        id: true,
        menuPrice: true,
        ingredients: true,
        accompaniments: true,
        packaging: true,
        costExtras: true,
        isPrep: true,
      },
    });
    if (!sop) throw new NotFoundException('Dish not found');
    if (sop.isPrep)
      throw new BadRequestException(
        'A prep recipe is made in the kitchen, not sold on the menu',
      );
    if (menuItemId) {
      const item = await this.prisma.menuItem.findFirst({
        where: { id: menuItemId, branchId },
        select: { id: true },
      });
      if (!item)
        throw new NotFoundException('Menu item not found in this branch');
    }
    const cost = dishCost(sop).total;
    await this.prisma.$transaction(async (tx) => {
      await tx.menuItem.updateMany({
        where: {
          branchId,
          sopId,
          ...(menuItemId ? { id: { not: menuItemId } } : {}),
        },
        data: { sopId: null },
      });
      if (!menuItemId) return;
      const item = await tx.menuItem.update({
        where: { id: menuItemId },
        data: {
          sopId,
          ...(cost !== null ? { costPrice: cost } : {}),
          ...(sop.menuPrice !== null ? { price: sop.menuPrice } : {}),
        },
      });
      // A dish without a menu price takes the item's, so costing has one.
      if (sop.menuPrice === null)
        await tx.sop.update({
          where: { id: sopId },
          data: { menuPrice: item.price },
        });
    });
    return { ok: true };
  }
}

/**
 * The dish's menu price changed (dish page, Excel): every POS item that sells
 * it takes the new price. Only on a change, so a branch's own price on an
 * item isn't undone by an unrelated save.
 */
export async function pushDishPrice(
  prisma: PrismaService,
  sopId: string,
  before: unknown,
  after: unknown,
) {
  const a = money(before);
  const b = money(after);
  if (b === null || (a !== null && Math.abs(a - b) < 0.005)) return;
  await prisma.menuItem.updateMany({ where: { sopId }, data: { price: b } });
}
