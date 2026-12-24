"use client";

import { PaymentDetailsButton } from "@/components/orders/payment-details";
import { Ban, Bike, Check, CreditCard, Eye, Globe, Printer, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OpenOrder } from "@/hooks/use-orders";
import { formatCurrency } from "@/lib/format";
import { tokenOf } from "@/lib/token";
import { useI18n } from "@/lib/i18n/context";

/**
 * Takeaway and delivery orders have no table tile to tap, so the POS table
 * screen lists the running ones: print the bill, or settle and close it.
 * Marking food served on the Kitchen Display doesn't finish an order —
 * taking the payment does.
 */
export function RunningOrders({
  orders,
  showToken,
  onPrintBill,
  onPay,
  onOpen,
  onCancel,
  onAccept,
  onView,
  accepting,
}: {
  orders: OpenOrder[];
  showToken: boolean;
  onPrintBill: (order: OpenOrder) => void;
  onPay: (order: OpenOrder) => void;
  /** Open the order: see its items, add more, edit. */
  onOpen: (order: OpenOrder) => void;
  /** Cancel a saved order; only offered to staff who may cancel. */
  onCancel?: (order: OpenOrder) => void;
  /** Accept a pending online / storefront / QR order (staff who may accept). */
  onAccept?: (order: OpenOrder) => void;
  /** Full details of a pending order, with accept / reject and a reason. */
  onView?: (order: OpenOrder) => void;
  accepting?: string | null;
}) {
  const { t } = useI18n();
  if (orders.length === 0) return null;
  return (
    <section aria-label="Running takeaway and delivery orders" className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">
        {t("pos.running")} <span className="tabular-nums">· {orders.length}</span>
      </h2>
      <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
        {orders.map((o) => {
          const token = showToken ? tokenOf(o.orderNumber) : null;
          const who = o.guestName || o.customer?.name;
          const count = (o.items ?? []).filter((i) => i.status !== "CANCELLED").reduce((n, i) => n + i.quantity, 0);
          const Icon = o.type === "DELIVERY" ? Bike : ShoppingBag;
          const pending = o.acceptance === "PENDING";
          const online = o.fromStorefront || o.channel === "ONLINE";
          return (
            <div
              key={o.id}
              className={
                pending
                  ? "flex w-64 shrink-0 flex-col gap-2 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 dark:bg-amber-500/10"
                  : "flex w-64 shrink-0 flex-col gap-2 rounded-xl border border-sky-400 bg-sky-50 p-3 dark:bg-sky-500/10"
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-foreground">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    {token ? `Token ${token}` : `#${o.orderNumber.split("-").pop()}`}
                    <span className="truncate font-normal text-muted-foreground">
                      ·{" "}
                      {o.aggregatorAccount
                        ? `${o.aggregatorAccount.name}${o.aggregatorRef ? ` #${o.aggregatorRef}` : ""}`
                        : o.type === "DELIVERY"
                          ? t("pos.delivery")
                          : t("pos.takeaway")}
                    </span>
                  </p>
                  {(pending || online) && (
                    <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      <Globe className="h-3 w-3" aria-hidden />
                      {o.fromStorefront ? "Website order" : o.payFirst ? "QR order" : "Online order"}
                      {pending ? (o.payFirst ? " · check UPI, then accept" : " · waiting to accept") : ""}
                    </p>
                  )}
                  <p className="truncate text-xs text-muted-foreground">
                    {who ? `${who} · ` : ""}
                    {count} {count === 1 ? t("pos.item1") : t("pos.items")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-sm font-semibold tabular-nums text-foreground">{formatCurrency(o.totalAmount)}</span>
                  {o.payments && o.payments.length > 0 && (
                    <PaymentDetailsButton
                      orderNumber={o.orderNumber}
                      payments={o.payments}
                      total={o.totalAmount}
                      className="h-7 w-7"
                    />
                  )}
                  {onCancel && !pending && !(o.payments?.length) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="-mr-1 h-7 w-7 text-destructive hover:text-destructive"
                      aria-label={`Cancel order ${o.orderNumber}`}
                      title="Cancel order"
                      onClick={() => onCancel(o)}
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              {pending ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <Button type="button" variant="outline" size="sm" className="h-9 gap-1 bg-background px-1" onClick={() => onView?.(o)}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  {onAccept ? (
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 gap-1"
                      disabled={accepting === o.id}
                      onClick={() => onAccept(o)}
                    >
                      <Check className="h-3.5 w-3.5" /> {accepting === o.id ? "Accepting…" : "Accept"}
                    </Button>
                  ) : (
                    <span className="self-center text-center text-[11px] text-muted-foreground">Manager to accept</span>
                  )}
                </div>
              ) : (
              <div className="grid grid-cols-3 gap-1.5">
                <Button type="button" variant="outline" size="sm" className="h-9 gap-1 bg-background px-1" onClick={() => onOpen(o)}>
                  <Eye className="h-3.5 w-3.5" /> {t("pos.open")}
                </Button>
                <Button type="button" variant="outline" size="sm" className="h-9 gap-1 bg-background px-1" onClick={() => onPrintBill(o)}>
                  <Printer className="h-3.5 w-3.5" /> {t("pos.bill")}
                </Button>
                <Button type="button" size="sm" className="h-9 gap-1" onClick={() => onPay(o)}>
                  <CreditCard className="h-3.5 w-3.5" /> {t("pos.pay")}
                </Button>
              </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
