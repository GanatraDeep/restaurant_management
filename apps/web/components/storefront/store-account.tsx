"use client";

import { Copy, Crown, Gift, LogOut, MapPin, Package, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import type { ShopperSession } from "@/lib/storefront/store";
import { storeFetch, TIER_COLORS, type StoreMe } from "@/lib/storefront/store-api";
import { Drawer, SfButton, SfInput } from "./store-ui";

const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** WhatsApp OTP sign-in. The token is kept on the phone, so it's asked once. */
export function StoreLogin({
  slug,
  open,
  onClose,
  onSignedIn,
  reason,
}: {
  slug: string;
  open: boolean;
  onClose: () => void;
  onSignedIn: (s: ShopperSession) => void;
  reason?: string;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"details" | "code">("details");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const r = await storeFetch<{ verified: boolean; token?: string }>(slug, "/login/start", {
        method: "POST",
        body: { name: name.trim(), phone },
      });
      if (r.verified && r.token) {
        onSignedIn({ token: r.token, name: name.trim(), phone });
      } else {
        setStep("code");
        toast.success("We sent a 6-digit code to your WhatsApp");
      }
    } catch (e) {
      toast.error(errText(e, "Could not send the code"));
    } finally {
      setBusy(false);
    }
  };
  const check = async () => {
    setBusy(true);
    try {
      const r = await storeFetch<{ token: string }>(slug, "/login/check", { method: "POST", body: { phone, code } });
      onSignedIn({ token: r.token, name: name.trim(), phone });
      setStep("details");
      setCode("");
    } catch (e) {
      toast.error(errText(e, "That code didn’t work"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Sign in">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-[var(--sf-muted)]">
          {reason ?? "Sign in with your mobile number to order, track orders and collect reward points."} You’ll stay signed in on this phone.
        </p>
        {step === "details" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void start();
            }}
          >
            <label className="flex flex-col gap-1 text-sm font-medium">
              Your name
              <SfInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Mobile number
              <SfInput
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                placeholder="10-digit mobile"
                required
              />
            </label>
            <SfButton type="submit" disabled={busy || !name.trim() || phone.replace(/\D/g, "").length < 10} className="py-3">
              {busy ? "Sending…" : "Continue"}
            </SfButton>
          </form>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void check();
            }}
          >
            <label className="flex flex-col gap-1 text-sm font-medium">
              6-digit code sent on WhatsApp to {phone}
              <SfInput
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                className="text-center text-2xl tracking-[.5em]"
                autoFocus
              />
            </label>
            <SfButton type="submit" disabled={busy || code.length !== 6} className="py-3">
              {busy ? "Checking…" : "Verify & continue"}
            </SfButton>
            <div className="flex justify-between text-sm">
              <button type="button" className="text-[var(--sf-muted)] underline" onClick={() => setStep("details")}>
                Change number
              </button>
              <button type="button" className="font-semibold text-[var(--sf-primary)]" disabled={busy} onClick={() => void start()}>
                Resend code
              </button>
            </div>
          </form>
        )}
      </div>
    </Drawer>
  );
}

const TYPE_LABEL: Record<string, string> = {
  EARN: "Earned",
  REDEEM: "Redeemed",
  BONUS: "Bonus",
  REFERRAL: "Referral",
  EXPIRE: "Expired",
  ADJUST: "Adjusted",
  REVERSAL: "Reversed",
  CASHBACK: "Cashback",
};

/** Loyalty card, tier progress, rewards, referral code and history. */
export function LoyaltyCard({ me }: { me: StoreMe }) {
  const l = me.loyalty;
  if (!l || !l.program.enabled) return null;
  const cashback = l.program.mode === "CASHBACK";
  return (
    <div className="flex flex-col gap-4">
      <div
        className="relative overflow-hidden rounded-[calc(var(--sf-radius)+4px)] p-5 text-white shadow-lg"
        style={{ background: l.tier ? (TIER_COLORS[l.tier.color] ?? TIER_COLORS.gray) : "var(--sf-primary)" }}
      >
        <Crown aria-hidden className="absolute -right-4 -top-4 h-28 w-28 opacity-20" />
        <div className="text-xs font-semibold uppercase tracking-wider opacity-90">{l.program.name}</div>
        <div className="mt-1 text-sm font-semibold drop-shadow">{l.tier ? `${l.tier.name} member` : "Member"}</div>
        <div className="mt-3 text-4xl font-extrabold drop-shadow">
          {cashback ? formatCurrency(l.customer.wallet) : `${l.customer.points} pts`}
        </div>
        <div className="text-sm opacity-95 drop-shadow">
          {cashback ? "Wallet balance: use it at checkout" : `Worth ${formatCurrency(l.pointsWorth)}`}
          {l.expiringSoon > 0 && ` · ${l.expiringSoon} expiring within 30 days`}
        </div>
        {l.next && (
          <div className="mt-3 text-xs opacity-95 drop-shadow">
            {l.next.spendNeeded ? `Spend ${formatCurrency(l.next.spendNeeded)} more` : ""}
            {l.next.spendNeeded && l.next.visitsNeeded ? " or " : ""}
            {l.next.visitsNeeded ? `${l.next.visitsNeeded} more visits` : ""} to reach {l.next.tier.name}
          </div>
        )}
        {l.tier?.perks && <div className="mt-1 text-xs opacity-95 drop-shadow">Perks: {l.tier.perks}</div>}
      </div>

      {l.customer.referralCode && (l.program.referrerBonus > 0 || l.program.refereeBonus > 0) && (
        <div className="flex items-center justify-between gap-3 rounded-[var(--sf-radius)] border border-dashed border-[var(--sf-primary)] p-3">
          <div>
            <div className="text-sm font-semibold">Refer a friend</div>
            <div className="text-xs text-[var(--sf-muted)]">
              They get {l.program.refereeBonus} pts, you get {l.program.referrerBonus} pts on their first order
            </div>
          </div>
          <SfButton
            variant="outline"
            className="px-3 py-1.5 font-mono"
            onClick={() => {
              void navigator.clipboard?.writeText(l.customer.referralCode!);
              toast.success("Code copied");
            }}
          >
            {l.customer.referralCode} <Copy className="h-3.5 w-3.5" />
          </SfButton>
        </div>
      )}

      {l.rewards.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Gift className="h-4 w-4" /> Rewards you can claim at checkout
          </div>
          <div className="grid grid-cols-2 gap-2">
            {l.rewards.map((r) => (
              <div
                key={r.id}
                className={`rounded-[var(--sf-radius)] border border-[var(--sf-border)] p-3 ${r.affordable ? "" : "opacity-60"}`}
              >
                <div className="text-sm font-semibold">{r.name}</div>
                <div className="text-xs text-[var(--sf-muted)]">{r.pointsCost} pts · worth {formatCurrency(r.value)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {l.history.length > 0 && (
        <div>
          <div className="mb-2 text-sm font-semibold">Points history</div>
          <ul className="flex flex-col divide-y divide-[var(--sf-border)] text-sm">
            {l.history.slice(0, 15).map((h) => (
              <li key={h.id} className="flex justify-between gap-2 py-2">
                <span>
                  {TYPE_LABEL[h.type] ?? h.type}
                  {h.note ? <span className="text-[var(--sf-muted)]"> · {h.note}</span> : null}
                  <span className="block text-xs text-[var(--sf-muted)]">{new Date(h.createdAt).toLocaleDateString()}</span>
                </span>
                <span className={`font-semibold ${h.points < 0 || h.amount < 0 ? "text-red-600" : "text-green-600"}`}>
                  {h.type === "CASHBACK" || (h.amount && !h.points)
                    ? `${h.amount > 0 ? "+" : ""}${formatCurrency(h.amount)}`
                    : `${h.points > 0 ? "+" : ""}${h.points}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function StoreAccount({
  slug,
  branchId,
  session,
  open,
  onClose,
  onSignOut,
  onReorder,
}: {
  slug: string;
  branchId: string;
  session: ShopperSession;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
  onReorder?: (items: { menuItemId: string; quantity: number; name: string }[]) => void;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"rewards" | "orders" | "profile">("rewards");
  const me = useQuery({
    queryKey: ["store-me", slug, branchId, session.token],
    queryFn: () => storeFetch<StoreMe>(slug, `/me?branchId=${branchId}`, { token: session.token }),
    enabled: open,
  });
  const orders = useQuery({
    queryKey: ["store-orders", slug, session.token],
    queryFn: () =>
      storeFetch<{ id: string; orderNumber: string; type: string; status: string; acceptance: string; totalAmount: number; createdAt: string; branch: { name: string }; items: { nameSnapshot: string; quantity: number; menuItemId: string }[] }[]>(
        slug,
        "/orders",
        { token: session.token },
      ),
    enabled: open && tab === "orders",
  });
  const [ref, setRef] = useState("");
  const [birthday, setBirthday] = useState("");
  const [anniversary, setAnniversary] = useState("");
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      storeFetch<StoreMe>(slug, `/me?branchId=${branchId}`, { method: "PATCH", body, token: session.token }),
    onSuccess: (d) => {
      qc.setQueryData(["store-me", slug, branchId, session.token], d);
      toast.success("Saved");
      setRef("");
    },
    onError: (e) => toast.error(errText(e, "Could not save")),
  });
  const delAddr = useMutation({
    mutationFn: (i: number) => storeFetch<StoreMe>(slug, `/me/addresses/${i}`, { method: "DELETE", token: session.token }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["store-me", slug] }),
  });
  const d = me.data;

  return (
    <Drawer open={open} onClose={onClose} title={`Hi, ${(d?.name ?? session.name).split(" ")[0]}`}>
      <div className="mb-4 flex gap-1 rounded-full bg-[var(--sf-soft)] p-1 text-sm font-medium">
        {(["rewards", "orders", "profile"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-full px-3 py-1.5 capitalize ${tab === t ? "bg-[var(--sf-primary)] text-[var(--sf-on-primary)]" : ""}`}
          >
            {t}
          </button>
        ))}
      </div>
      {me.isLoading && <div className="py-10 text-center text-[var(--sf-muted)]">Loading…</div>}
      {d && tab === "rewards" && (
        <div className="flex flex-col gap-4">
          {d.loyalty?.program.enabled ? <LoyaltyCard me={d} /> : <p className="text-sm text-[var(--sf-muted)]">This outlet has no rewards program yet.</p>}
          {!d.verified && (
            <p className="rounded-[var(--sf-radius)] bg-[var(--sf-soft)] p-3 text-xs text-[var(--sf-muted)]">
              Points can be used once your number is verified with a WhatsApp code.
            </p>
          )}
        </div>
      )}
      {tab === "orders" && (
        <div className="flex flex-col gap-3">
          {orders.isLoading && <div className="py-10 text-center text-[var(--sf-muted)]">Loading…</div>}
          {orders.data?.length === 0 && <div className="py-10 text-center text-[var(--sf-muted)]">No orders yet.</div>}
          {orders.data?.map((o) => (
            <div key={o.id} className="rounded-[var(--sf-radius)] border border-[var(--sf-border)] p-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/s/${slug}/order/${o.id}`} className="font-semibold text-[var(--sf-primary)]">
                  <Package className="mr-1 inline h-4 w-4" />#{o.orderNumber.split("-").pop()}
                </Link>
                <span className="text-sm font-bold">{formatCurrency(o.totalAmount)}</span>
              </div>
              <div className="mt-1 line-clamp-2 text-xs text-[var(--sf-muted)]">
                {o.items.map((i) => `${i.quantity} × ${i.nameSnapshot}`).join(", ")}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-[var(--sf-muted)]">
                  {new Date(o.createdAt).toLocaleString()} · {o.status === "PAID" ? "Completed" : o.status === "CANCELLED" ? "Cancelled" : "In progress"}
                </span>
                {onReorder && (
                  <button
                    className="font-semibold text-[var(--sf-primary)]"
                    onClick={() => onReorder(o.items.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity, name: i.nameSnapshot })))}
                  >
                    Reorder
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {d && tab === "profile" && (
        <div className="flex flex-col gap-5">
          <div className="text-sm">
            <div className="font-semibold">{d.name}</div>
            <div className="text-[var(--sf-muted)]">+91 {d.phone}</div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-sm font-semibold">Celebrations (we’ll send you bonus points)</div>
            <label className="flex items-center justify-between gap-3 text-sm">
              Birthday
              <SfInput type="date" className="max-w-44" value={birthday || (d.birthday ?? "").slice(0, 10)} onChange={(e) => setBirthday(e.target.value)} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              Anniversary
              <SfInput type="date" className="max-w-44" value={anniversary || (d.anniversary ?? "").slice(0, 10)} onChange={(e) => setAnniversary(e.target.value)} />
            </label>
            <SfButton
              variant="outline"
              disabled={save.isPending || (!birthday && !anniversary)}
              onClick={() => save.mutate({ ...(birthday ? { birthday } : {}), ...(anniversary ? { anniversary } : {}) })}
            >
              Save dates
            </SfButton>
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-sm font-semibold">Have a friend’s referral code?</div>
            <div className="flex gap-2">
              <SfInput value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="e.g. RIYA4K7Q" />
              <SfButton disabled={!ref || save.isPending} onClick={() => save.mutate({ referralCode: ref })}>
                Apply
              </SfButton>
            </div>
          </div>
          {d.addresses.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="text-sm font-semibold">Saved addresses</div>
              {d.addresses.map((a, i) => (
                <div key={`${a.address}-${i}`} className="flex items-start gap-2 rounded-[var(--sf-radius)] border border-[var(--sf-border)] p-3 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sf-primary)]" />
                  <div className="flex-1">
                    <div className="font-medium">{a.label || "Address"}</div>
                    <div className="text-[var(--sf-muted)]">
                      {a.address} · {a.pincode}
                    </div>
                  </div>
                  <button aria-label="Delete address" onClick={() => delAddr.mutate(i)}>
                    <Trash2 className="h-4 w-4 text-[var(--sf-muted)]" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <SfButton variant="ghost" className="justify-start text-red-600" onClick={onSignOut}>
            <LogOut className="h-4 w-4" /> Sign out
          </SfButton>
        </div>
      )}
    </Drawer>
  );
}
