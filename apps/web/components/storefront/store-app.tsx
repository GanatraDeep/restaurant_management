"use client";

import type { FoodIconKey } from "@/lib/storefront/food-icons";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { PublicMenuItem } from "@/components/order/guest-types";
import { ModifierPickerDialog } from "@/components/pos/modifier-picker-dialog";
import { formatCurrency } from "@/lib/format";
import {
  addToCart,
  cartKey,
  cartTotals,
  needsPicker,
  readJson,
  setQty,
  writeJson,
  type StoreCartLine,
  type StoreInfo,
  type StoreMenu,
} from "@/lib/storefront/store";
import { getTemplate, resolveTheme, type ThemeOverrides } from "@/lib/storefront/templates";
import { BookingDrawer, type BookingApi } from "./store-booking";
import { StoreSite } from "./store-site";
import { Drawer, SfButton, ThemeScope } from "./store-ui";

export interface CheckoutContext {
  cart: StoreCartLine[];
  subtotal: number;
  clearCart: () => void;
  close: () => void;
}

export function StoreApp({
  info,
  menu,
  menuLoading,
  slug,
  branchId,
  onBranchChange,
  icons,
  topBar,
  signedInName,
  onOpenAccount,
  renderCheckout,
  extra,
  booking,
}: {
  info: StoreInfo;
  menu: StoreMenu | undefined;
  menuLoading?: boolean;
  slug: string;
  branchId: string;
  onBranchChange: (id: string) => void;
  icons?: Record<string, FoodIconKey>;
  topBar?: ReactNode;
  signedInName?: string | null;
  onOpenAccount: () => void;
  renderCheckout: (ctx: CheckoutContext) => ReactNode;
  /** More drawers (account, login) rendered inside the theme. */
  extra?: ReactNode;
  /** "Book a table"; must be stable (memoised). Omit to hide booking. */
  booking?: BookingApi;
}) {
  const [cart, setCart] = useState<StoreCartLine[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [picker, setPicker] = useState<PublicMenuItem | null>(null);
  const [view, setView] = useState<"closed" | "cart" | "checkout">("closed");
  const [bookOpen, setBookOpen] = useState(false);
  const bookable = info.branches.filter((b) => b.bookings);
  const key = cartKey(slug, branchId);

  // The basket survives a reload (per outlet).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from localStorage after mount
    setCart(readJson<StoreCartLine[]>(key) ?? []);
    setLoadedKey(key);
  }, [key]);
  useEffect(() => {
    if (loadedKey === key) writeJson(key, cart.length ? cart : null);
  }, [cart, key, loadedKey]);

  const addPlain = useCallback(
    (item: PublicMenuItem) =>
      setCart((c) =>
        addToCart(c, {
          menuItemId: item.id,
          name: item.name,
          label: "",
          unitPrice: Number(item.price),
          modifierIds: [],
          icon: icons?.[item.id],
        }),
      ),
    [icons],
  );

  const onAdd = (item: PublicMenuItem) => (needsPicker(item) ? setPicker(item) : addPlain(item));
  const onDecrement = (menuItemId: string) =>
    setCart((c) => {
      const lines = c.filter((l) => l.menuItemId === menuItemId);
      const last = lines[lines.length - 1];
      return last ? setQty(c, last.key, last.quantity - 1) : c;
    });

  const totals = cartTotals(cart);
  const template = getTemplate(info.storefront.template);
  const { tokens } = resolveTheme(template, info.storefront.theme as ThemeOverrides);
  const close = () => setView("closed");

  return (
    <>
      <StoreSite
        info={info}
        menu={menu}
        menuLoading={menuLoading}
        branchId={branchId}
        onBranchChange={onBranchChange}
        cart={cart}
        onAdd={onAdd}
        onDecrement={onDecrement}
        onOpenCart={() => setView("cart")}
        onOpenAccount={onOpenAccount}
        signedInName={signedInName}
        icons={icons}
        topBar={topBar}
        onBook={booking && bookable.length ? () => setBookOpen(true) : undefined}
      />
      <ThemeScope tokens={tokens}>
        <Drawer
          open={view === "cart"}
          onClose={close}
          title="Your order"
          footer={
            cart.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--sf-muted)]">Item total</span>
                  <span className="font-bold">{formatCurrency(totals.subtotal)}</span>
                </div>
                <SfButton className="w-full py-3 text-base" onClick={() => setView("checkout")}>
                  Checkout
                </SfButton>
              </div>
            )
          }
        >
          {cart.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center text-[var(--sf-muted)]">
              <ShoppingBag className="h-10 w-10" />
              Your cart is empty. Add something tasty!
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--sf-border)]">
              {cart.map((l) => (
                <li key={l.key} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{l.name}</div>
                    {l.label && <div className="text-xs text-[var(--sf-muted)]">{l.label}</div>}
                    <input
                      value={l.note ?? ""}
                      onChange={(e) => setCart((c) => c.map((x) => (x.key === l.key ? { ...x, note: e.target.value.slice(0, 120) } : x)))}
                      placeholder="Cooking request (optional)"
                      className="mt-1 w-full bg-transparent text-xs text-[var(--sf-muted)] outline-none placeholder:text-[var(--sf-muted)]/70"
                    />
                  </div>
                  <div className="flex items-center rounded-[var(--sf-radius)] border border-[var(--sf-border)]">
                    <button aria-label="Less" className="p-1.5" onClick={() => setCart((c) => setQty(c, l.key, l.quantity - 1))}>
                      {l.quantity === 1 ? <Trash2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                    </button>
                    <span className="min-w-6 text-center text-sm font-bold">{l.quantity}</span>
                    <button aria-label="More" className="p-1.5" onClick={() => setCart((c) => setQty(c, l.key, l.quantity + 1))}>
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="w-20 text-right text-sm font-semibold">{formatCurrency(l.unitPrice * l.quantity)}</div>
                </li>
              ))}
            </ul>
          )}
        </Drawer>
        {view === "checkout" &&
          renderCheckout({
            cart,
            subtotal: totals.subtotal,
            clearCart: () => setCart([]),
            close,
          })}
        {extra}
        {booking && bookable.length > 0 && (
          <BookingDrawer
            open={bookOpen}
            onClose={() => setBookOpen(false)}
            branches={bookable}
            branchId={branchId}
            api={booking}
          />
        )}
      </ThemeScope>
      <ModifierPickerDialog
        item={picker}
        open={!!picker}
        onOpenChange={(open) => !open && setPicker(null)}
        onConfirm={(ids, label, portion) => {
          if (!picker) return;
          const extraPrice = ids.reduce((sum, id) => {
            const m = picker.modifierGroups.flatMap((g) => g.modifierGroup.modifiers).find((x) => x.id === id);
            return sum + (m ? Number(m.priceAdjustment) : 0);
          }, 0);
          const kind = portion?.kind === "HALF" || portion?.kind === "FULL" ? portion.kind : undefined;
          const variant = portion?.kind === "VARIANT" ? portion.customLabel : undefined;
          const base = variant
            ? Number(picker.variants?.find((v) => v.name === variant)?.price ?? picker.price)
            : kind === "HALF"
              ? Number(picker.halfPrice ?? picker.price)
              : Number(picker.price);
          setCart((c) =>
            addToCart(c, {
              menuItemId: picker.id,
              name: picker.name,
              label: [variant ?? (kind === "HALF" ? "Half" : kind === "FULL" && picker.halfPrice ? "Full" : ""), label].filter(Boolean).join(" · "),
              unitPrice: base + extraPrice,
              modifierIds: ids,
              portion: kind,
              variant,
            }),
          );
        }}
      />
    </>
  );
}
