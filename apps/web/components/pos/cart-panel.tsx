"use client";

import { useQuery } from "@tanstack/react-query";
import { PaymentDetailsButton } from "@/components/orders/payment-details";
import { ChefHat, ChevronLeft, CreditCard, Info, Minus, Pencil, Plus, Printer, Save, ShoppingCart, Store, Trash2, UserRound } from "lucide-react";
import { Fragment, useEffect, useRef } from "react";
import { ItemNote } from "@/components/order/item-note";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CartLine } from "@/components/pos/cart-line";
import type { OpenOrder } from "@/hooks/use-orders";
import { FOOD_APP_DISCLAIMER, type FoodApp } from "@/hooks/use-food-apps";
type SavedItem = NonNullable<OpenOrder["items"]>[number];
import type { RestaurantTable } from "@/hooks/use-tables";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { groupOrderItems } from "@/lib/order-lines";
import { subtotalOf } from "@/lib/pricing-preview";
import { useI18n } from "@/lib/i18n/context";

export type PosOrderType = "DINE_IN" | "TAKEAWAY" | "DELIVERY";
export interface DeliveryDetails {
  address: string;
  pincode: string;
  phone: string;
}
/** Takeaway / delivery guest, typed in while taking the order. */
export interface GuestDetails {
  phone: string;
  name: string;
}

interface LookupResult {
  customer: { id: string; name: string | null; address: string | null; orders: number } | null;
}

/**
 * Mobile and name for a takeaway / delivery order, like the counter's paper
 * pad: a returning guest's name (and address) fills in from their number.
 */
function GuestFields({
  branchId,
  guest,
  onChange,
  orderType,
  delivery,
  onDeliveryChange,
}: {
  branchId: string | null;
  guest: GuestDetails;
  onChange: (g: GuestDetails) => void;
  orderType: PosOrderType;
  delivery: DeliveryDetails;
  onDeliveryChange: (d: DeliveryDetails) => void;
}) {
  const digits = guest.phone.replace(/\D/g, "");
  const { data } = useQuery({
    queryKey: ["pos", "customer-lookup", branchId, digits],
    queryFn: () => api.get<LookupResult>(`/orders/customer-lookup?branchId=${branchId}&phone=${digits}`),
    enabled: !!branchId && digits.length >= 10,
    staleTime: 60_000,
  });
  const found = digits.length >= 10 ? data?.customer : null;
  // Fill in once per number, never over what staff already typed.
  const filledFor = useRef("");
  useEffect(() => {
    if (!found || filledFor.current === digits) return;
    filledFor.current = digits;
    if (!guest.name.trim() && found.name) onChange({ ...guest, name: found.name });
    if (orderType === "DELIVERY" && !delivery.address.trim() && found.address) {
      onDeliveryChange({ ...delivery, address: found.address });
    }
  }, [found, digits, guest, onChange, orderType, delivery, onDeliveryChange]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-2">
        <Input
          placeholder={orderType === "DELIVERY" ? "Mobile" : "Mobile (optional)"}
          inputMode="tel"
          autoComplete="off"
          aria-label="Customer mobile"
          value={guest.phone}
          onChange={(e) => onChange({ ...guest, phone: e.target.value })}
        />
        <Input
          placeholder="Name"
          autoComplete="off"
          aria-label="Customer name"
          value={guest.name}
          onChange={(e) => onChange({ ...guest, name: e.target.value })}
        />
      </div>
      {found && (
        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <UserRound className="h-3 w-3" />
          Returning customer{found.orders > 0 ? ` · ${found.orders} order${found.orders === 1 ? "" : "s"} before` : ""}
        </p>
      )}
    </div>
  );
}

export function CartPanel({
  lines,
  orderType,
  onOrderTypeChange,
  tables,
  tableId,
  onTableChange,
  onIncrement,
  onDecrement,
  onRemove,
  onNoteChange,
  branchId = null,
  guest = { phone: "", name: "" },
  onGuestChange,
  onSubmit,
  isSubmitting,
  submittingPrint = false,
  onBackToTables,
  onEditBill,
  onCancelOrder,
  onRemoveItem,
  onRepeatItem,
  onLessItem,
  existingOrder,
  onPayExisting,
  onPrintKot,
  onPrintBill,
  openBills,
  selectedBillId,
  onSelectBill,
  checkingTable = false,
  delivery,
  onDeliveryChange,
  scheduledFor,
  onScheduledForChange,
  takeawayCharge = 0,
  apps = [],
  app = null,
  onAppChange,
  appRef = "",
  onAppRefChange,
}: {
  lines: CartLine[];
  orderType: PosOrderType;
  onOrderTypeChange: (type: PosOrderType) => void;
  tables: RestaurantTable[];
  tableId: string;
  onTableChange: (id: string) => void;
  onIncrement: (key: string) => void;
  onDecrement: (key: string) => void;
  onRemove: (key: string) => void;
  /** Kitchen note on a new line ("Less spicy"). */
  onNoteChange?: (key: string, note: string) => void;
  branchId?: string | null;
  /** Takeaway / delivery guest typed in with the order. */
  guest?: GuestDetails;
  onGuestChange?: (g: GuestDetails) => void;
  /** Save the new items (KOT to the kitchen); `print` also prints this round's KOT here. */
  onSubmit: (print: boolean) => void;
  isSubmitting: boolean;
  /** Which of the two save buttons is busy. */
  submittingPrint?: boolean;
  /** Dine-in: back to the table grid (the unsent cart is kept for this table). */
  onBackToTables?: () => void;
  /** Change or remove items already sent (opens Edit bill). */
  onEditBill?: () => void;
  /** Cancel the saved order (any source: table, QR, takeaway, delivery…). */
  onCancelOrder?: () => void;
  /** Take one saved item off the bill (guest changed their mind). */
  onRemoveItem?: (item: { id: string; nameSnapshot: string; quantity: number }) => void;
  /** "+" on a saved line: one more of the same, as a new round (new KOT). */
  onRepeatItem?: (item: SavedItem) => void;
  /** "−" on a saved line: one fewer on its newest round not yet started. */
  onLessItem?: (item: SavedItem) => void;
  /** The selected table's open bill: shown in full, with Print KOT / Print bill / Pay. */
  existingOrder?: OpenOrder;
  onPayExisting?: () => void;
  onPrintKot?: () => void;
  onPrintBill?: () => void;
  /** All unpaid bills on the selected table (more than one is possible). */
  openBills?: { id: string; orderNumber: string }[];
  selectedBillId?: string | null;
  onSelectBill?: (id: string) => void;
  /** The table's open bills are still loading - sending now could start a duplicate bill. */
  checkingTable?: boolean;
  delivery: DeliveryDetails;
  onDeliveryChange: (d: DeliveryDetails) => void;
  scheduledFor: string;
  onScheduledForChange: (v: string) => void;
  /** Takeaway (packing) charge this bill will carry; 0 = none. */
  takeawayCharge?: number;
  /** Food apps whose orders are punched in by hand (active ones). */
  apps?: FoodApp[];
  /** The food app this order is for (null = the restaurant's own order). */
  app?: FoodApp | null;
  onAppChange?: (id: string | null) => void;
  /** The app's own order id, typed in from the app. */
  appRef?: string;
  onAppRefChange?: (v: string) => void;
}) {
  const { t } = useI18n();
  const subtotal = subtotalOf(lines.map((l) => l.unitPrice * l.quantity));
  const deliveryReady =
    orderType !== "DELIVERY" ||
    (delivery.address.trim().length >= 5 && delivery.pincode.trim().length >= 3 && guest.phone.replace(/\D/g, "").length >= 6);
  const canSubmit =
    lines.length > 0 && (orderType !== "DINE_IN" || !!tableId) && deliveryReady && !isSubmitting && !checkingTable;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Tabs value={app ? "" : orderType} onValueChange={(v) => onOrderTypeChange(v as PosOrderType)}>
        <TabsList className="w-full">
          <TabsTrigger value="DINE_IN" className="flex-1">
            {t("pos.dineIn")}
          </TabsTrigger>
          <TabsTrigger value="TAKEAWAY" className="flex-1">
            {t("pos.takeaway")}
          </TabsTrigger>
          <TabsTrigger value="DELIVERY" className="flex-1">
            {t("pos.delivery")}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {apps.length > 0 && onAppChange && (!existingOrder || app) && (
        <div className="-mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Food apps">
          {apps.map((a) => {
            const on = app?.id === a.id;
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                disabled={!!existingOrder && !on}
                onClick={() => onAppChange(on ? null : a.id)}
                className={
                  on
                    ? "flex h-8 items-center gap-1.5 rounded-lg border border-transparent px-2.5 text-xs font-semibold text-white"
                    : "flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                }
                style={on ? { background: a.color || "var(--primary)" } : undefined}
              >
                <Store className="h-3.5 w-3.5" />
                {a.name}
              </button>
            );
          })}
        </div>
      )}

      {onBackToTables && ((orderType === "DINE_IN" && tableId) || (orderType !== "DINE_IN" && existingOrder)) ? (
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1 pl-2" onClick={onBackToTables}>
            <ChevronLeft className="h-4 w-4" /> {t("pos.allTables")}
          </Button>
          <p className="min-w-0 flex-1 truncate text-right text-sm font-semibold text-foreground">
            {app
              ? app.name
              : orderType !== "DINE_IN"
              ? orderType === "DELIVERY"
                ? t("pos.delivery")
                : t("pos.takeaway")
              : (() => {
                  const t = tables.find((table) => table.id === tableId);
                  return t ? (t.name ?? (/^\d/.test(t.number) ? `Table T${t.number}` : t.number)) : "Table";
                })()}
            {existingOrder && <span className="font-normal text-muted-foreground"> · #{existingOrder.orderNumber}</span>}
          </p>
          {existingOrder && onEditBill && (
            <Tip label="Edit bill">
              <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Edit bill" onClick={onEditBill}>
                <Pencil className="h-4 w-4" />
              </Button>
            </Tip>
          )}
          {existingOrder && onPrintKot && (
            <Tip label="Reprint the whole KOT">
              <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Reprint KOT" onClick={onPrintKot}>
                <ChefHat className="h-4 w-4" />
              </Button>
            </Tip>
          )}
          {existingOrder?.payments && existingOrder.payments.length > 0 && (
            <PaymentDetailsButton
              orderNumber={existingOrder.orderNumber}
              payments={existingOrder.payments}
              total={existingOrder.totalAmount}
            />
          )}
          {existingOrder && onCancelOrder && (
            <Tip label="Cancel this whole order">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                aria-label="Cancel this whole order"
                onClick={onCancelOrder}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </Tip>
          )}
        </div>
      ) : (
      orderType === "DINE_IN" && (
        <Select value={tableId} onValueChange={(v) => onTableChange(v ?? "")}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select table">
              {(value: string | null) => {
                const t = tables.find((table) => table.id === value);
                if (!t) return "Select table";
                return `${t.name ?? `Table ${t.number}`}${t.status === "OCCUPIED" ? " (occupied)" : ""}`;
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {tables.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name ?? `Table ${t.number}`} {t.status === "OCCUPIED" ? "(occupied)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
      )}

      {app && (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            {FOOD_APP_DISCLAIMER}
          </p>
          {existingOrder ? (
            existingOrder.aggregatorRef && (
              <p className="text-sm font-medium">
                {app.name} order #{existingOrder.aggregatorRef}
              </p>
            )
          ) : (
            <Input
              placeholder={`${app.name} order ID (optional)`}
              aria-label={`${app.name} order ID`}
              value={appRef}
              maxLength={60}
              onChange={(e) => onAppRefChange?.(e.target.value)}
            />
          )}
        </div>
      )}

      {!app && orderType !== "DINE_IN" && !existingOrder && onGuestChange && (
        <GuestFields
          branchId={branchId}
          guest={guest}
          onChange={onGuestChange}
          orderType={orderType}
          delivery={delivery}
          onDeliveryChange={onDeliveryChange}
        />
      )}
      {orderType !== "DINE_IN" && existingOrder && (existingOrder.guestName || existingOrder.customer) && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <UserRound className="h-3.5 w-3.5" />
          {[existingOrder.guestName ?? existingOrder.customer?.name, existingOrder.customer?.phone].filter(Boolean).join(" · ")}
        </p>
      )}

      {!app && orderType === "DELIVERY" && (
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
          <Input
            placeholder="Delivery address"
            value={delivery.address}
            onChange={(e) => onDeliveryChange({ ...delivery, address: e.target.value })}
          />
          <Input
            placeholder="Pincode"
            inputMode="numeric"
            value={delivery.pincode}
            onChange={(e) => onDeliveryChange({ ...delivery, pincode: e.target.value })}
          />
        </div>
      )}

      {!app && orderType !== "DINE_IN" && (
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Schedule for later (optional)
          <Input
            type="datetime-local"
            value={scheduledFor}
            onChange={(e) => onScheduledForChange(e.target.value)}
          />
        </label>
      )}

      {checkingTable && (
        <p role="status" className="rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
          Checking this table&apos;s open bills…
        </p>
      )}
      {openBills && openBills.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" role="group" aria-label="Open bills on this table">
          <span>{openBills.length} open bills here — add to:</span>
          {openBills.map((b) => (
            <Button
              key={b.id}
              type="button"
              size="sm"
              variant={b.id === selectedBillId ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              aria-pressed={b.id === selectedBillId}
              onClick={() => onSelectBill?.(b.id)}
            >
              #{b.orderNumber}
            </Button>
          ))}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {lines.length === 0 && !existingOrder ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <ShoppingCart className="h-8 w-8 opacity-40" />
            <p className="text-sm">{t("pos.cartEmpty")}</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card">
              <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                <th className="py-2 font-medium">{t("pos.item")}</th>
                <th className="w-[6.5rem] py-2 text-center font-medium">{t("pos.qty")}</th>
                <th className="w-20 py-2 text-right font-medium">{t("pos.price")}</th>
                {onRemoveItem && existingOrder && <th className="w-8" aria-hidden />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {/* Already sent: read-only, with where it is in the kitchen. */}
              {groupOrderItems(existingOrder?.items ?? []).map((g) => {
                const statusText = (st: string) => (ITEM_STATUS[st] ? t(`status.${st}`) : st);
                // "Sent", or "2 Served · 2 Sent" when the rounds are at different stages.
                const byStatus = new Map<string, number>();
                for (const i of g.items) byStatus.set(i.status, (byStatus.get(i.status) ?? 0) + i.quantity);
                const status =
                  byStatus.size === 1
                    ? statusText(g.items[0].status)
                    : [...byStatus].map(([st, n]) => `${n} ${statusText(st)}`).join(" · ");
                // The bin takes off the newest round that hasn't gone to the kitchen.
                const removable = [...g.items].reverse().find((i) => i.status === "NEW" || i.status === "ACCEPTED");
                return (
                  <tr key={g.key} className={g.cancelled ? "text-muted-foreground line-through" : "text-foreground"}>
                    <td className="py-2 pr-2 align-top">
                      <span className="block">{g.nameSnapshot}</span>
                      <span className="text-[11px] text-muted-foreground no-underline">
                        {[
                          g.modifiers.map((m) => m.nameSnapshot).join(", "),
                          g.kitchenNote ? `“${g.kitchenNote}”` : null,
                          status,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </td>
                    <td className="py-2 align-top">
                      {g.cancelled || (!onRepeatItem && !onLessItem) ? (
                        <span className="block text-center tabular-nums">{g.quantity}</span>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          {onLessItem && (
                            <Tip
                              label={
                                !removable
                                  ? "The kitchen has started this — use Edit bill"
                                  : g.quantity <= 1
                                    ? "Only one left — use the bin to remove it"
                                    : `One less ${g.nameSnapshot}`
                              }
                            >
                              {/* A span keeps the tip working on a disabled button. */}
                              <span>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-7 w-7"
                                  aria-label={`One less ${g.nameSnapshot}`}
                                  disabled={!removable || g.quantity <= 1}
                                  onClick={() => removable && g.quantity > 1 && onLessItem(removable)}
                                >
                                  <Minus className="h-3 w-3" />
                                </Button>
                              </span>
                            </Tip>
                          )}
                          <span className="w-6 text-center tabular-nums">{g.quantity}</span>
                          {onRepeatItem && (
                            <Tip label={`One more ${g.nameSnapshot} (new KOT)`}>
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`One more ${g.nameSnapshot}`}
                                onClick={() => onRepeatItem(g.items[g.items.length - 1])}
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </Tip>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2 text-right align-top tabular-nums">{formatCurrency(g.lineTotal)}</td>
                    {onRemoveItem && (
                      <td className="py-1 pl-1 text-right align-top">
                        {removable && (
                          <Tip
                            label={
                              g.items.length > 1
                                ? `Remove the last ${removable.quantity} ${removable.nameSnapshot}`
                                : "Remove this item from the bill"
                            }
                          >
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              aria-label={`Remove ${removable.nameSnapshot} from the bill`}
                              onClick={() => onRemoveItem(removable)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </Tip>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {existingOrder && lines.length > 0 && (
                <tr>
                  <td colSpan={3} className="pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-primary">
                    {t("pos.newItems")}
                  </td>
                </tr>
              )}
              {lines.map((line) => (
                <Fragment key={line.key}>
                <tr className="text-foreground">
                  <td className="py-2 pr-2 align-middle">
                    <span className="block font-medium">{line.name}</span>
                    {line.modifierLabel && <span className="block text-[11px] text-muted-foreground">{line.modifierLabel}</span>}
                  </td>
                  <td className="py-2 align-middle">
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={line.quantity === 1 ? `Remove ${line.name}` : `One less ${line.name}`}
                        onClick={() => (line.quantity === 1 ? onRemove(line.key) : onDecrement(line.key))}
                      >
                        {line.quantity === 1 ? <Trash2 className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                      </Button>
                      <span className="w-6 text-center tabular-nums">{line.quantity}</span>
                      <Button variant="outline" size="icon" className="h-7 w-7" aria-label={`One more ${line.name}`} onClick={() => onIncrement(line.key)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </td>
                  <td className="py-2 text-right align-middle font-medium tabular-nums">{formatCurrency(line.unitPrice * line.quantity)}</td>
                </tr>
                {onNoteChange && (
                  // Its own row: the open note box and chips get the full width.
                  <tr className="border-t-0!">
                    <td colSpan={3} className="pb-2">
                      <ItemNote value={line.note ?? ""} onChange={(n) => onNoteChange(line.key, n)} className="-mt-1" />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
        {existingOrder && lines.length === 0 && (
          <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
            {t("pos.addRound")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-border pt-3">
        {takeawayCharge > 0 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{t("pos.takeawayCharge")}</span>
            <span className="tabular-nums">{formatCurrency(takeawayCharge)}</span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">{t("pos.total")}</span>
          <span className="text-lg font-semibold tabular-nums text-foreground">
            {formatCurrency(subtotal + (existingOrder ? Number(existingOrder.totalAmount) : 0) + takeawayCharge)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-11 gap-1.5" disabled={!canSubmit} onClick={() => onSubmit(false)}>
            <Save className="h-4 w-4" />
            {isSubmitting && !submittingPrint ? t("pos.saving") : t("pos.save")}
          </Button>
          <Button className="h-11 gap-1.5" disabled={!canSubmit} onClick={() => onSubmit(true)}>
            <Printer className="h-4 w-4" />
            {isSubmitting && submittingPrint ? t("pos.saving") : t("pos.savePrintKot")}
          </Button>
          {existingOrder && (
            <>
              <Button variant="outline" className="h-11 gap-1.5" onClick={onPrintBill}>
                <Printer className="h-4 w-4" /> {t("pos.printBill")}
              </Button>
              <Button variant="secondary" className="h-11 gap-1.5" onClick={onPayExisting}>
                <CreditCard className="h-4 w-4" /> {t("pos.settlePay")}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const ITEM_STATUS: Record<string, string> = {
  NEW: "Sent",
  ACCEPTED: "Accepted",
  PREPARING: "Cooking",
  READY: "Ready",
  SERVED: "Served",
  CANCELLED: "Cancelled",
};
