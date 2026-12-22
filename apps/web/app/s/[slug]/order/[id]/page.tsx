"use client";

import { ArrowLeft, CheckCircle2, ChefHat, Clock, Copy, PackageCheck, Phone, Bike, Sparkles, XCircle } from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { use, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { SfButton, SfInput, ThemeScope } from "@/components/storefront/store-ui";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { readJson, sessionKey, type ShopperSession, type StoreInfo } from "@/lib/storefront/store";
import { storeFetch, type StoreOrderStatus } from "@/lib/storefront/store-api";
import { getTemplate, resolveTheme, type ThemeOverrides } from "@/lib/storefront/templates";
import { buildUpiUri } from "@/lib/upi";
import { cn } from "@/lib/utils";

function steps(o: StoreOrderStatus) {
  const cancelled = o.status === "CANCELLED" || o.acceptance === "REJECTED";
  const accepted = o.acceptance === "ACCEPTED" || o.acceptance === "NOT_REQUIRED";
  const items = o.items.filter((i) => i.status !== "CANCELLED");
  const cooking = items.some((i) => ["PREPARING", "READY", "SERVED"].includes(i.status));
  const ready = items.length > 0 && items.every((i) => ["READY", "SERVED"].includes(i.status));
  const out = o.deliveryStatus === "PICKED_UP" || o.deliveryStatus === "DELIVERED";
  const done = o.status === "PAID" || o.deliveryStatus === "DELIVERED";
  return {
    cancelled,
    list: [
      { label: "Order placed", done: true, icon: Clock },
      { label: "Accepted by the restaurant", done: accepted, icon: CheckCircle2 },
      { label: "Being prepared", done: cooking || ready || out || done, icon: ChefHat },
      o.type === "DELIVERY"
        ? { label: "Out for delivery", done: out || done, icon: Bike }
        : { label: "Ready for pickup", done: ready || done, icon: PackageCheck },
      { label: o.type === "DELIVERY" ? "Delivered" : "Picked up", done, icon: PackageCheck },
    ],
  };
}

export default function StoreOrderPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = use(params);
  const [session, setSession] = useState<ShopperSession | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shopper sign-in lives on this phone
    setSession(readJson<ShopperSession>(sessionKey(slug)));
    setLoaded(true);
  }, [slug]);

  const info = useQuery({ queryKey: ["store", slug], queryFn: () => storeFetch<StoreInfo>(slug, ""), retry: false });
  const order = useQuery({
    queryKey: ["store-order", slug, id, session?.token],
    queryFn: () => storeFetch<StoreOrderStatus>(slug, `/orders/${id}`, { token: session!.token }),
    enabled: !!session,
    refetchInterval: (q) => (q.state.data && (q.state.data.status === "PAID" || q.state.data.status === "CANCELLED") ? false : 8000),
  });

  const template = getTemplate(info.data?.storefront.template);
  const { tokens } = resolveTheme(template, info.data?.storefront.theme as ThemeOverrides);
  const o = order.data;

  const markPaid = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await storeFetch(slug, `/orders/${id}/paid`, { method: "POST", token: session.token, body: { reference: ref.trim() || undefined } });
      await order.refetch();
      toast.success("Thanks! The restaurant will confirm your payment.");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not update");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemeScope tokens={tokens} className="min-h-dvh">
      <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">
        <Link href={`/s/${slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--sf-primary)]">
          <ArrowLeft className="h-4 w-4" /> {info.data?.restaurant.name ?? "Back to store"}
        </Link>
        {loaded && !session && <p className="text-center text-[var(--sf-muted)]">Sign in on the store page to see this order.</p>}
        {order.error && <p className="text-center text-red-600">{order.error instanceof ApiError ? order.error.message : "Order not found"}</p>}
        {o && (() => {
          const s = steps(o);
          const amount = o.bill?.balanceDue ?? o.bill?.totalDue ?? 0;
          return (
            <>
              <div className="rounded-[calc(var(--sf-radius)+4px)] bg-[var(--sf-surface)] p-5 shadow-sm ring-1 ring-[var(--sf-border)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm text-[var(--sf-muted)]">Order #{o.orderNumber.split("-").pop()}</div>
                    <h1 className="text-2xl font-bold">
                      {s.cancelled ? "Order cancelled" : o.status === "PAID" ? "Order complete" : o.acceptance === "PENDING" ? "Waiting for the restaurant" : "Your order is on its way"}
                    </h1>
                    {o.token && <div className="mt-1 text-sm">Token <span className="text-lg font-bold">{o.token}</span></div>}
                    {o.scheduledFor && <div className="mt-1 text-sm text-[var(--sf-muted)]">Scheduled for {new Date(o.scheduledFor).toLocaleString()}</div>}
                    {o.deliveryEtaAt && o.type === "DELIVERY" && !s.cancelled && o.status !== "PAID" && (
                      <div className="mt-1 text-sm text-[var(--sf-muted)]">Arriving around {new Date(o.deliveryEtaAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                    )}
                  </div>
                  {s.cancelled ? <XCircle className="h-10 w-10 text-red-600" /> : <ChefHat className="h-10 w-10 text-[var(--sf-primary)]" />}
                </div>
                {!s.cancelled && (
                  <ol className="mt-5 flex flex-col gap-3">
                    {s.list.map((st) => (
                      <li key={st.label} className="flex items-center gap-3">
                        <span
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-full",
                            st.done ? "bg-[var(--sf-primary)] text-[var(--sf-on-primary)]" : "bg-[var(--sf-soft)] text-[var(--sf-muted)]",
                          )}
                        >
                          <st.icon className="h-4 w-4" />
                        </span>
                        <span className={cn("text-sm", st.done ? "font-semibold" : "text-[var(--sf-muted)]")}>{st.label}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {o.upi && o.acceptance === "PENDING" && (
                <div className="flex flex-col items-center gap-3 rounded-[calc(var(--sf-radius)+4px)] border-2 border-[var(--sf-primary)] bg-[var(--sf-surface)] p-5 text-center">
                  {o.guestPaidAt ? (
                    <>
                      <CheckCircle2 className="h-8 w-8 text-green-600" />
                      <div className="font-semibold">Payment noted — the restaurant is checking it</div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-semibold">Pay {formatCurrency(amount)} by UPI to confirm</div>
                      <div className="rounded-xl bg-white p-3">
                        <QRCodeSVG value={buildUpiUri({ vpa: o.upi.vpa, name: o.upi.payeeName, amount, note: `Order ${o.orderNumber}`, ref: o.orderNumber })} size={180} />
                      </div>
                      <a
                        href={buildUpiUri({ vpa: o.upi.vpa, name: o.upi.payeeName, amount, note: `Order ${o.orderNumber}`, ref: o.orderNumber })}
                        className="w-full"
                      >
                        <SfButton className="w-full py-3">Open UPI app</SfButton>
                      </a>
                      <button
                        className="inline-flex items-center gap-1 text-xs text-[var(--sf-muted)]"
                        onClick={() => {
                          void navigator.clipboard?.writeText(o.upi!.vpa);
                          toast.success("UPI ID copied");
                        }}
                      >
                        {o.upi.vpa} <Copy className="h-3 w-3" />
                      </button>
                      <SfInput value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UPI reference no. (optional)" />
                      <SfButton variant="outline" className="w-full" disabled={busy} onClick={() => void markPaid()}>
                        I’ve paid
                      </SfButton>
                    </>
                  )}
                </div>
              )}

              <div className="rounded-[calc(var(--sf-radius)+4px)] bg-[var(--sf-surface)] p-5 ring-1 ring-[var(--sf-border)]">
                <div className="mb-3 font-semibold">{o.type === "DELIVERY" ? "Delivery" : "Takeaway"} from {o.branch.name}</div>
                {o.deliveryAddress && <div className="mb-3 text-sm text-[var(--sf-muted)]">{o.deliveryAddress}</div>}
                <ul className="flex flex-col gap-1.5 text-sm">
                  {o.items.map((i) => (
                    <li key={i.id} className={cn("flex justify-between", i.status === "CANCELLED" && "line-through opacity-60")}>
                      <span>
                        {i.quantity} × {i.nameSnapshot}
                      </span>
                      <span>{formatCurrency(i.lineTotal)}</span>
                    </li>
                  ))}
                </ul>
                {o.bill && (
                  <div className="mt-3 flex flex-col gap-1 border-t border-[var(--sf-border)] pt-3 text-sm">
                    {o.bill.discountAmount > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Discount{o.bill.couponCode ? ` (${o.bill.couponCode})` : ""}</span>
                        <span>− {formatCurrency(o.bill.discountAmount)}</span>
                      </div>
                    )}
                    {o.bill.loyaltyDiscountAmount > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Reward points ({o.bill.loyaltyPointsRedeemed})</span>
                        <span>− {formatCurrency(o.bill.loyaltyDiscountAmount)}</span>
                      </div>
                    )}
                    {o.bill.deliveryFee > 0 && (
                      <div className="flex justify-between">
                        <span>Delivery fee</span>
                        <span>{formatCurrency(o.bill.deliveryFee)}</span>
                      </div>
                    )}
                    {o.bill.takeawayCharge > 0 && (
                      <div className="flex justify-between">
                        <span>Packing</span>
                        <span>{formatCurrency(o.bill.takeawayCharge)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-bold">
                      <span>Total</span>
                      <span>{formatCurrency(o.bill.totalDue)}</span>
                    </div>
                  </div>
                )}
                {o.pointsEarned > 0 && <div className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-green-600">
                    <Sparkles className="h-4 w-4" /> You earned {o.pointsEarned} reward points</div>}
                {o.branch.phone && (
                  <a href={`tel:${o.branch.phone}`} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[var(--sf-primary)]">
                    <Phone className="h-4 w-4" /> Call the restaurant
                  </a>
                )}
              </div>
            </>
          );
        })()}
      </div>
    </ThemeScope>
  );
}
