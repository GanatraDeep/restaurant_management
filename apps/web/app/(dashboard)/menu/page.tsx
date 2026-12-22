"use client";

import { PosTitle } from "@/components/kitchen/pos-title";
import { BookOpen, EyeOff, Layers, Leaf, Pencil, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { AddCategoryDialog } from "@/components/menu/add-category-dialog";
import { AddItemDialog } from "@/components/menu/add-item-dialog";
import { ComboComponentsDialog } from "@/components/menu/combo-components-dialog";
import { EditCategoryDialog } from "@/components/menu/edit-category-dialog";
import { EditItemDialog } from "@/components/menu/edit-item-dialog";
import { MenuTransferMenu } from "@/components/menu/menu-transfer";
import { StationsDialog } from "@/components/menu/stations-dialog";
import { AddOnsDialog } from "@/components/menu/add-ons-dialog";
import { DeleteCategoryDialog } from "@/components/menu/delete-category-dialog";
import { JainBadge } from "@/components/menu/jain-badge";
import { jainAvailable } from "@nodedr-restaurant/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResponsiveTabs } from "@/components/ui/nav-picker";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import {
  useCategories,
  useDeleteMenuItem,
  useMenuItems,
  useUpdateMenuItem,
  type MenuCategory,
  type MenuItem,
} from "@/hooks/use-menu";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function MenuPage() {
  const { branchId } = useBranch();
  const { data: me } = useCurrentUser();
  // menu.view alone is read-only; every edit control needs menu.manage.
  const canManage = hasPermission(me?.user, "menu.manage");
  const { data: categories, isLoading: categoriesLoading } = useCategories(branchId);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(undefined);
  const { data: items, isLoading: itemsLoading } = useMenuItems(branchId, selectedCategoryId);
  const { data: allItems } = useMenuItems(branchId);
  const deleteItem = useDeleteMenuItem(branchId);
  const updateItem = useUpdateMenuItem(branchId);
  // Quick on/off for an item (sold out today, seasonal): off hides it from the
  // QR menu and blocks it on the POS until it's switched back on.
  const setAvailable = (item: MenuItem, isActive: boolean) =>
    updateItem.mutate(
      { id: item.id, dto: { isActive } },
      {
        onSuccess: () => toast.success(isActive ? `${item.name} is back on` : `${item.name} switched off`),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not update the item"),
      },
    );
  // Favourites lead the POS ("Favourite items") and the QR menu.
  const favouriteButton = (item: MenuItem) =>
    canManage ? (
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0"
        aria-pressed={item.isFavorite}
        aria-label={item.isFavorite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
        title={item.isFavorite ? "Favourite — shown first on the POS and QR menu" : "Mark as favourite"}
        onClick={() =>
          updateItem.mutate(
            { id: item.id, dto: { isFavorite: !item.isFavorite } },
            {
              onSuccess: () => toast.success(item.isFavorite ? `${item.name} removed from favourites` : `${item.name} added to favourites`),
              onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not update the item"),
            },
          )
        }
      >
        <Star className={cn("h-4 w-4", item.isFavorite ? "fill-warning text-warning" : "text-muted-foreground")} />
      </Button>
    ) : item.isFavorite ? (
      <Star className="h-4 w-4 shrink-0 fill-warning text-warning" aria-label="Favourite" />
    ) : null;
  // Rasoi OS: an item linked to its Dish Library recipe opens it.
  const canSeeRecipes = hasPermission(me?.user, "sop.view");
  const recipeLink = (item: MenuItem) =>
    item.sopId && canSeeRecipes ? (
      <Link
        href={`/sop/${item.sopId}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F4E8D3] px-1.5 py-0.5 text-[10px] font-semibold text-[#7a5410] hover:underline dark:bg-[#3a2e14] dark:text-[#f2cd7a]"
        title="Recipe, cost and price come from the Dish Library"
      >
        <BookOpen className="h-3 w-3" /> Recipe
      </Link>
    ) : null;
  const availability = (item: MenuItem, className?: string) =>
    canManage ? (
      // A <div>, not a <label>: a label around the switch passes the click on and flips it twice.
      <div className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
        <Switch
          checked={item.isActive}
          onCheckedChange={(v) => setAvailable(item, v)}
          aria-label={`${item.name} available`}
        />
        <span className="w-6">{item.isActive ? "On" : "Off"}</span>
      </div>
    ) : (
      !item.isActive && <Badge variant="secondary" className={className}>Off</Badge>
    );
  const [comboItem, setComboItem] = useState<MenuItem | null>(null);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  const selectedCategory = categories?.find((c) => c.id === selectedCategoryId);

  const [deletingCategory, setDeletingCategory] = useState<MenuCategory | null>(null);
  const onDeleteCategory = (category: MenuCategory) => setDeletingCategory(category);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <PosTitle section="menu" sub={<>{canManage ? "Categories, items, and pricing" : "Categories, items, and pricing (view only)"}</>} />
        </div>
        <div className="flex flex-wrap gap-2">
          {branchId && canManage && <AddOnsDialog branchId={branchId} />}
          {branchId && canManage && <StationsDialog branchId={branchId} />}
          {branchId && <MenuTransferMenu branchId={branchId} canManage={canManage} />}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[260px_1fr]">
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
              Categories
            </h2>
          </div>

          {categoriesLoading ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9 rounded-lg" />
              ))}
            </div>
          ) : (
            <>
            {/* Phones: one swipeable row of big tap-friendly chips. */}
            <div className="flex flex-col gap-3 xl:hidden">
              <ResponsiveTabs
                mobileOnly
                label="Category"
                value={selectedCategoryId ?? "all"}
                onChange={(id) => setSelectedCategoryId(id === "all" ? undefined : id)}
                items={[{ id: "all", label: "All items" }, ...(categories ?? []).map((c) => ({ id: c.id, label: c.name, hint: `${c._count.items} items${c.showOnWebsite ? "" : " · hidden"}` }))]}
              />
              {selectedCategory && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/60 px-3 py-2">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium text-foreground">{selectedCategory.name}</span>
                    {!selectedCategory.showOnWebsite && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <EyeOff className="h-3 w-3" /> Hidden from website
                      </span>
                    )}
                  </span>
                  {canManage && (
<div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="sm" className="h-10 gap-1.5 px-3" onClick={() => setEditingCategory(selectedCategory)}>
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="h-10 gap-1.5 px-3 text-destructive" onClick={() => onDeleteCategory(selectedCategory)}>
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </div>
)}
                </div>
              )}
            </div>
            <div className="hidden flex-col gap-1 xl:flex">
              <button
                onClick={() => setSelectedCategoryId(undefined)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                  !selectedCategoryId
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                All items
              </button>
              {categories?.map((cat) => (
                <div
                  key={cat.id}
                  className={cn(
                    "group flex items-center justify-between rounded-lg pl-3 pr-1 py-1 text-left text-sm font-medium transition-colors",
                    selectedCategoryId === cat.id
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <button
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className="min-w-0 flex-1 truncate py-1 text-left"
                  >
                    {cat.name}
                  </button>
                  {!cat.showOnWebsite && (
                    <span title="Hidden from website" className="mr-1 shrink-0 text-muted-foreground">
                      <EyeOff className="h-3.5 w-3.5" />
                      <span className="sr-only">Hidden from website</span>
                    </span>
                  )}
                  <span className={cn("shrink-0 text-xs text-muted-foreground", canManage && "group-hover:hidden")}>
                    {cat._count.items}
                  </span>
                  {canManage && (
<div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-primary"
                      title="Edit category"
                      onClick={() => setEditingCategory(cat)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      title="Delete category"
                      onClick={() => onDeleteCategory(cat)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
)}
                </div>
              ))}
            </div>
            </>
          )}

          {canManage && <AddCategoryDialog branchId={branchId} />}
        </Card>

        <Card className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-medium text-foreground">Items</h2>
            {canManage && <AddItemDialog branchId={branchId} categories={categories ?? []} />}
          </div>

          {itemsLoading ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 rounded-lg" />
              ))}
            </div>
          ) : items && items.length > 0 ? (
            <>
            <ul className="flex flex-col divide-y divide-border md:hidden">
              {items.map((item) => (
                <li key={item.id} className={cn("flex flex-col gap-2 py-3 first:pt-0", !item.isActive && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- uploaded asset served from the backend, not a Next-optimizable remote source
                      <img src={item.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-md object-cover" />
                    ) : (
                      <div className="h-12 w-12 shrink-0 rounded-md bg-secondary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        {item.isVeg && <Leaf className="h-3.5 w-3.5 shrink-0 text-success" />}
                        <span className="min-w-0 break-words">{item.name}</span>
                        {jainAvailable(item) && <JainBadge />}
                        {recipeLink(item)}
                        {favouriteButton(item)}
                        {item.sendToKitchen === false && (
                          <Badge
                            variant="outline"
                            className="shrink-0 px-1.5 py-0 text-[10px] font-medium"
                            title={item.counterSlip === false ? "Never printed on any KOT or counter slip" : "Printed on the counter slip, not the kitchen KOT"}
                          >
                            {item.counterSlip === false ? "No KOT" : "Counter"}
                          </Badge>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.category.name}
                        {item.station ? ` · ${item.station.name}` : ""}
                        {` · ${Number(item.taxRatePercent)}% tax`}
                      </p>
                      {item.variants?.length > 0 && (
                        <p className="mt-0.5 text-xs text-foreground">
                          {item.variants.map((v) => `${v.name} ${formatCurrency(v.price)}`).join(" · ")}
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{formatCurrency(item.price)}</p>
                  </div>
                  {canManage && (
<div className="flex items-center justify-end gap-1">
                    {availability(item, "mr-auto")}
                    <Button variant="outline" size="sm" className={cn("h-10 gap-1.5 px-3", item.isCombo && "text-primary")} onClick={() => setComboItem(item)}>
                      <Layers className="h-4 w-4" /> Combo
                    </Button>
                    <Button variant="outline" size="sm" className="h-10 gap-1.5 px-3" onClick={() => setEditingItem(item)}>
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-10 w-10 text-destructive"
                      aria-label={`Delete ${item.name}`}
                      onClick={() =>
                        deleteItem.mutate(item.id, {
                          onSuccess: () => toast.success(`${item.name} removed`),
                          onError: (err) =>
                            toast.error(err instanceof ApiError ? err.message : "Could not remove item"),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
)}
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Station</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Tax</TableHead>
                  <TableHead>Available</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id} className={cn(!item.isActive && "[&>td:not(:nth-last-child(-n+2))]:opacity-50")}>
                    <TableCell className="font-medium text-foreground">
                      <div className="flex items-center gap-3">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- uploaded asset served from the backend, not a Next-optimizable remote source
                          <img
                            src={item.imageUrl}
                            alt=""
                            className="h-9 w-9 shrink-0 rounded-md object-cover"
                          />
                        ) : (
                          <div className="h-9 w-9 shrink-0 rounded-md bg-secondary" />
                        )}
                        {item.isVeg && <Leaf className="h-3.5 w-3.5 shrink-0 text-success" />}
                        {item.name}
                        {jainAvailable(item) && <JainBadge />}
                        {recipeLink(item)}
                        {favouriteButton(item)}
                        {item.sendToKitchen === false && (
                          <Badge
                            variant="outline"
                            className="shrink-0 px-1.5 py-0 text-[10px] font-medium"
                            title={item.counterSlip === false ? "Never printed on any KOT or counter slip" : "Printed on the counter slip, not the kitchen KOT"}
                          >
                            {item.counterSlip === false ? "No KOT" : "Counter"}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{item.category.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.station ? (
                        <Badge variant="secondary" className="font-normal">
                          {item.station.name}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {item.variants?.length > 0 ? (
                        <div className="flex flex-col items-end gap-0.5">
                          {item.variants.map((v) => (
                            <span key={v.name} className="whitespace-nowrap text-xs">
                              <span className="text-muted-foreground">{v.name}</span> {formatCurrency(v.price)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        formatCurrency(item.price)
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {Number(item.taxRatePercent)}%
                    </TableCell>
                    <TableCell>{availability(item)}</TableCell>
                    <TableCell>
                      {canManage && (
<div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn(
                            "h-8 w-8 text-muted-foreground hover:text-primary",
                            item.isCombo && "text-primary",
                          )}
                          title="Combo components"
                          onClick={() => setComboItem(item)}
                        >
                          <Layers className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          title="Edit item"
                          onClick={() => setEditingItem(item)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          title="Delete item"
                          onClick={() =>
                            deleteItem.mutate(item.id, {
                              onSuccess: () => toast.success(`${item.name} removed`),
                              onError: (err) =>
                                toast.error(err instanceof ApiError ? err.message : "Could not remove item"),
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <p className="text-sm font-medium text-foreground">No items yet</p>
              <p className="text-sm text-muted-foreground">
                {canManage
                  ? "Add a category, then add your first menu item — or bring in your whole menu at once with Import / Export → Import from Excel."
                  : "Nothing has been added to this menu yet."}
              </p>
            </div>
          )}
        </Card>
      </div>

      <ComboComponentsDialog
        branchId={branchId}
        item={comboItem}
        allItems={allItems ?? []}
        open={!!comboItem}
        onOpenChange={(open) => !open && setComboItem(null)}
      />

      {editingCategory && (
        <EditCategoryDialog
          branchId={branchId}
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
        />
      )}

      {deletingCategory && (
        <DeleteCategoryDialog
          key={deletingCategory.id}
          branchId={branchId}
          category={deletingCategory}
          categories={categories ?? []}
          onClose={() => setDeletingCategory(null)}
          onDeleted={() => {
            if (selectedCategoryId === deletingCategory.id) setSelectedCategoryId(undefined);
          }}
        />
      )}

      {editingItem && (
        <EditItemDialog
          branchId={branchId}
          item={editingItem}
          categories={categories ?? []}
          onClose={() => setEditingItem(null)}
        />
      )}
    </div>
  );
}
