"use client";

import { Bike, CalendarClock, Gift, MapPin, Smartphone, Store, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { serviceTypes, type ShopperSession, type StoreBranch, type StoreCartLine } from "@/lib/storefront/store";
import { storeFetch, type StoreMe, type StoreOrderStatus } from "@/lib/storefront/store-api";
import { uuid } from "@/lib/uuid";
import { cn } from "@/lib/utils";
import { Drawer, SfButton, SfInput } from "./store-ui";

type Zone = { delivers: boolean; reason?: string; fee?: number; minOrderAmount?: number; etaMinutes?: number | null };

function Choice({ active, onClick, icon, title, sub }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center gap-2 rounded-[var(--sf-radius)] border-2 p-3 text-left",
        active ? "border-[var(--sf-primary)] bg-[color-mix(in_srgb,var(--sf-primary)_8%,transparent)]" : "border-[var(--sf-border)]",
      )}
    >
      {icon}
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        {sub && <span className="block text-xs text-[var(--sf-muted)]">{sub}</span>}
      </span>
    </button>
  );
}

export function StoreCheckout({
  slug,
  branch,
  cart,
  subtotal,
  session,
  onNeedLogin,
  onClose,
  onPlaced,
}: {
  slug: string;
  branch: StoreBranch;
  cart: StoreCartLine[];
  subtotal: number;
  session: ShopperSession | null;
  onNeedLogin: () => void;
  onClose: () => void;
  onPlaced: () => void;
}) {
  const router = useRouter();
  const types = serviceTypes(branch);
  const [type, setType] = useState<"DELIVERY" | "TAKEAWAY">(types[0] ?? "TAKEAWAY");
  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState("");
  const [label, setLabel] = useState("Home");
  const [payment, setPayment] = useState<"PAY_NOW" | "COD">(branch.payNow ? "PAY_NOW" : "COD");
  const [notes, setNotes] = useState("");
  const [coupon, setCoupon] = useState("");
  const [usePoints, setUsePoints] = useState(0);
  const [rewardId, setRewardId] = useState<string | null>(null);
  const [scheduleOn, setScheduleOn] = useState(!branch.open);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(() => uuid());

  const me = useQuery({
    queryKey: ["store-me", slug, branch.id, session?.token],
    queryFn: () => storeFetch<StoreMe>(slug, `/me?branchId=${branch.id}`, { token: session!.token }),
    enabled: !!session,
  });
  const quote = useQuery({
    queryKey: ["store-quote", slug, branch.id, session?.token, subtotal],
    queryFn: () =>
      storeFetch<{ maxPoints: number; pointValue: number; balance: number }>(
        slug,
        `/me/redeem-quote?branchId=${branch.id}&amount=${subtotal}`,
        { token: session!.token },
      ),
    enabled: !!session,
  });

  // Prefill the latest saved address.
  const saved = useMemo(() => me.data?.addresses ?? [], [me.data]);
  useEffect(() => {
    if (!address && saved[0]) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill once addresses load
      setAddress(saved[0].address);
      setPincode(saved[0].pincode);
      setLabel(saved[0].label ?? "Home");
    }
  }, [saved, address]);

  const zone = useQuery({
    queryKey: ["store-zone", slug, branch.id, pincode],
    queryFn: () => storeFetch<Zone>(slug, `/branches/${branch.id}/delivery-check?pincode=${pincode}`),
    enabled: type === "DELIVERY" && /^\d{6}$/.test(pincode),
  });
  const deliveryFee = type === "DELIVERY" && zone.data?.delivers ? (zone.data.fee ?? 0) : 0;
  const belowMin = type === "DELIVERY" && zone.data?.delivers && (zone.data.minOrderAmount ?? 0) > subtotal;
  const reward = me.data?.loyalty?.rewards.find((r) => r.id === rewardId);
  const pointsDiscount = reward ? Math.min(reward.value, subtotal) : usePoints * (quote.data?.pointValue ?? 0);
  const estimate = Math.max(0, subtotal - pointsDiscount) + deliveryFee;
  const program = me.data?.loyalty?.program;
  const canUsePoints = !!session && me.data?.verified && program?.enabled && program.mode === "POINTS";

  // Earliest time a scheduled order may be for (set when the drawer opens).
  const [minSchedule] = useState(() => {
    const d = new Date(Date.now() + 30 * 60_000);
    d.setSeconds(0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });

  const place = async () => {
    if (!session) return onNeedLogin();
    if (type === "DELIVERY" && (!address.trim() || !/^\d{6}$/.test(pincode))) {
      toast.error("Add your full address and a 6-digit pincode");
      return;
    }
    if (type === "DELIVERY" && zone.data && !zone.data.delivers) {
      toast.error(zone.data.reason ?? "We don’t deliver there");
      return;
    }
    setBusy(true);
    try {
      const order = await storeFetch<StoreOrderStatus>(slug, "/orders", {
        method: "POST",
        token: session.token,
        body: {
          branchId: branch.id,
          type,
          payment,
          notes: notes.trim() || undefined,
          scheduledFor: scheduleOn && when ? new Date(when).toISOString() : undefined,
          delivery: type === "DELIVERY" ? { address: address.trim(), pincode, label } : undefined,
          loyaltyPoints: !rewardId && usePoints > 0 ? usePoints : undefined,
          loyaltyRewardId: rewardId ?? undefined,
          couponCode: coupon.trim() || undefined,
          clientRequestId: requestId,
          items: cart.map((l) => ({
            menuItemId: l.menuItemId,
            quantity: l.quantity,
            modifierIds: l.modifierIds,
            portion: l.portion,
            variant: l.variant,
            kitchenNote: l.note?.trim() || undefined,
          })),
        },
      });
      onPlaced();
      router.push(`/s/${slug}/order/${order.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onNeedLogin();
      toast.error(e instanceof ApiError ? e.message : "Could not place the order");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Checkout"
      wide
      footer={
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-sm">
            <span className="text-[var(--sf-muted)]">Estimated total (taxes as applicable)</span>
            <span className="text-lg font-bold">{formatCurrency(estimate)}</span>
          </div>
          {belowMin && (
            <div className="text-xs text-red-600">Minimum order for delivery here is {formatCurrency(zone.data!.minOrderAmount!)}</div>
          )}
          <SfButton
            className="w-full py-3.5 text-base"
            disabled={busy || cart.length === 0 || !!belowMin || (scheduleOn && !when) || branch.paused}
            onClick={() => void place()}
          >
            {!session ? "Sign in to place order" : busy ? "Placing…" : payment === "PAY_NOW" ? "Place order & pay" : "Place order"}
          </SfButton>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {branch.paused && (
          <div className="rounded-[var(--sf-radius)] bg-red-500/10 p-3 text-sm text-red-700">This outlet has paused online orders for now.</div>
        )}
        {types.length > 1 && (
          <div className="flex gap-2">
            <Choice
              active={type === "DELIVERY"}
              onClick={() => setType("DELIVERY")}
              icon={<Bike className="h-5 w-5" />}
              title="Delivery"
              sub={branch.zones.length ? `${Math.min(...branch.zones.map((z) => z.etaMinutes))}+ min` : undefined}
            />
            <Choice active={type === "TAKEAWAY"} onClick={() => setType("TAKEAWAY")} icon={<Store className="h-5 w-5" />} title="Takeaway" sub="Pick up at the outlet" />
          </div>
        )}

        {type === "DELIVERY" && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4" /> Delivery address
            </div>
            {saved.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {saved.map((a, i) => (
                  <button
                    key={`${a.address}-${i}`}
                    onClick={() => {
                      setAddress(a.address);
                      setPincode(a.pincode);
                      setLabel(a.label ?? "Home");
                    }}
                    className={cn(
                      "min-w-40 rounded-[var(--sf-radius)] border p-2 text-left text-xs",
                      a.address === address ? "border-[var(--sf-primary)]" : "border-[var(--sf-border)]",
                    )}
                  >
                    <div className="font-semibold">{a.label || "Saved"}</div>
                    <div className="line-clamp-2 text-[var(--sf-muted)]">{a.address}</div>
                  </button>
                ))}
              </div>
            )}
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              placeholder="Flat / house no., building, street, landmark"
              className="w-full rounded-[calc(var(--sf-radius)*.7)] border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)]"
            />
            <div className="flex gap-2">
              <SfInput value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="Pincode" className="max-w-32" />
              <select
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="rounded-[calc(var(--sf-radius)*.7)] border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 text-sm"
              >
                <option>Home</option>
                <option>Work</option>
                <option>Other</option>
              </select>
            </div>
            {zone.data && (
              <div className={cn("text-xs", zone.data.delivers ? "text-green-600" : "text-red-600")}>
                {zone.data.delivers
                  ? `We deliver here${zone.data.fee ? ` · delivery fee ${formatCurrency(zone.data.fee)}` : " · free delivery"}${zone.data.etaMinutes ? ` · ~${zone.data.etaMinutes} min` : ""}`
                  : zone.data.reason}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={scheduleOn} onChange={(e) => setScheduleOn(e.target.checked)} disabled={!branch.open} />
            <CalendarClock className="h-4 w-4" /> Schedule for later {!branch.open && <span className="font-normal text-[var(--sf-muted)]">(we’re closed now)</span>}
          </label>
          {scheduleOn && <SfInput type="datetime-local" min={minSchedule} value={when} onChange={(e) => setWhen(e.target.value)} />}
        </div>

        <div className="flex flex-col gap-2">
          <div className="text-sm font-semibold">Payment</div>
          <div className="flex gap-2">
            {branch.payNow && (
              <Choice active={payment === "PAY_NOW"} onClick={() => setPayment("PAY_NOW")} icon={<Smartphone className="h-5 w-5" />} title="Pay now (UPI)" sub="GPay, PhonePe, Paytm…" />
            )}
            {branch.cod && (
              <Choice
                active={payment === "COD"}
                onClick={() => setPayment("COD")}
                icon={<Wallet className="h-5 w-5" />}
                title={type === "DELIVERY" ? "Cash on delivery" : "Pay at pickup"}
                sub="Cash or UPI"
              />
            )}
          </div>
        </div>

        {canUsePoints && (quote.data?.balance ?? 0) > 0 && (
          <div className="flex flex-col gap-2 rounded-[var(--sf-radius)] border border-[var(--sf-border)] p-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">{program?.name}: {quote.data?.balance} points</span>
              {pointsDiscount > 0 && <span className="font-semibold text-green-600">− {formatCurrency(pointsDiscount)}</span>}
            </div>
            {(quote.data?.maxPoints ?? 0) > 0 ? (
              <>
                <input
                  type="range"
                  min={0}
                  max={quote.data!.maxPoints}
                  value={rewardId ? 0 : usePoints}
                  onChange={(e) => {
                    setRewardId(null);
                    setUsePoints(Number(e.target.value));
                  }}
                  className="accent-[var(--sf-primary)]"
                />
                <div className="text-xs text-[var(--sf-muted)]">
                  Use {rewardId ? 0 : usePoints} of up to {quote.data!.maxPoints} points on this order
                </div>
              </>
            ) : (
              <div className="text-xs text-[var(--sf-muted)]">Not enough points to use on this order yet.</div>
            )}
            {(me.data?.loyalty?.rewards ?? []).filter((r) => r.affordable).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {me.data!.loyalty!.rewards
                  .filter((r) => r.affordable)
                  .map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        setUsePoints(0);
                        setRewardId(rewardId === r.id ? null : r.id);
                      }}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        rewardId === r.id ? "border-[var(--sf-primary)] bg-[var(--sf-primary)] text-[var(--sf-on-primary)]" : "border-[var(--sf-border)]",
                      )}
                    >
                      <Gift className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                      {r.name} · {r.pointsCost} pts
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="text-sm font-semibold">Coupon</div>
          <SfInput value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Have a code?" />
        </div>

        <div className="flex flex-col gap-2">
          <div className="text-sm font-semibold">Note for the restaurant</div>
          <SfInput value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. ring the bell, extra napkins" maxLength={300} />
        </div>

        <div className="rounded-[var(--sf-radius)] bg-[var(--sf-soft)] p-3 text-xs text-[var(--sf-muted)]">
          {cart.length} item{cart.length > 1 ? "s" : ""} · {formatCurrency(subtotal)}
          {deliveryFee ? ` + delivery ${formatCurrency(deliveryFee)}` : ""}. The restaurant confirms the final bill (taxes, coupon) when it accepts your order.
        </div>
      </div>
    </Drawer>
  );
}
