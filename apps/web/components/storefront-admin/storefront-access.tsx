"use client";

import { CheckCircle2, Gift, Lock, Package } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  type StorefrontAccess,
  useBuyStorefront,
  useClaimStorefrontTrial,
  useRequestStorefront,
} from "@/hooks/use-storefront";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/**
 * Whether the store can go live, and how to unlock it: a free trial anyone
 * can start once, a 6-month / 1-year term (top-up on the POS plan), a
 * POS + storefront bundle plan, or asking the platform team.
 */
export function StorefrontAccessCard({ access }: { access: StorefrontAccess }) {
  const buy = useBuyStorefront();
  const request = useRequestStorefront();
  const trial = useClaimStorefrontTrial();
  const money = (minor: number) => formatCurrency(minor / 100, access.currency);
  const price = money(access.priceMinor);
  const until = access.paidUntil ? fmtDate(access.paidUntil) : null;
  const terms = access.mode === "TERMS" ? (access.terms ?? []) : [];

  if (access.allowed && !access.canBuy && !access.trialActive) {
    return (
      <Card className="flex flex-row items-center gap-3 p-4 text-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        <span>
          Online store is available: <b>{access.reason}</b>
        </span>
      </Card>
    );
  }

  const onBuy = (months?: number) =>
    buy.mutate(months, {
      onSuccess: (r) =>
        r && toast.success("Payment received — your online store is unlocked"),
      onError: (e) =>
        toast.error(
          e instanceof ApiError || e instanceof Error
            ? e.message
            : "Payment failed",
        ),
    });
  const onRequest = () =>
    request.mutate(undefined, {
      onSuccess: () => toast.success("Request sent. We'll turn it on shortly."),
      onError: (e) =>
        toast.error(
          e instanceof ApiError ? e.message : "Could not send the request",
        ),
    });
  const onTrial = () =>
    trial.mutate(undefined, {
      onSuccess: () =>
        toast.success(`Free trial started — your store can go live now`),
      onError: (e) =>
        toast.error(
          e instanceof ApiError ? e.message : "Could not start the trial",
        ),
    });

  const status = access.trialActive
    ? `Free trial until ${fmtDate(access.trialEndsAt!)}`
    : access.allowed
      ? `Active${until ? ` until ${until}` : ""}`
      : "Not live yet";

  const detail = access.trialActive
    ? access.afterTrial
    : access.allowed
      ? terms.length
        ? "Extend now — a new term starts when the current one ends."
        : `Renew for ${price} a month to keep it running.`
      : access.needsPosPlan
        ? "The online store is a top-up on your POS plan — renew your POS plan first, then add it."
        : access.canBuy
          ? terms.length
            ? `${price} a month, sold as ${terms.map((t) => t.label).join(" or ")}. Design it now and go live once it's on.`
            : `Design it now; unlock it for ${price}${access.mode === "MONTHLY" ? " a month" : " one time"} to go live.`
          : `${access.reason}. You can design it now and publish once it's on.`;

  const canPay = access.canBuy && access.onlinePayments;

  return (
    <Card className="flex flex-col gap-4 p-4 text-sm">
      <div className="flex items-start gap-3">
        {access.allowed ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        )}
        <div className="min-w-0">
          <div className="font-medium text-foreground">{status}</div>
          <div className="text-muted-foreground">{detail}</div>
        </div>
      </div>

      {access.canClaimTrial && (
        <div className="flex flex-col gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-500/40 dark:bg-emerald-500/10">
          <div className="flex items-start gap-2">
            <Gift className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <div>
              <p className="font-medium text-foreground">
                Try it free for {access.trialDays} days
              </p>
              <p className="text-muted-foreground">
                No payment now.{" "}
                <b className="text-foreground">{access.afterTrial}</b>
              </p>
            </div>
          </div>
          <Button
            className="w-full shrink-0 sm:w-auto"
            onClick={onTrial}
            disabled={trial.isPending}
          >
            {trial.isPending ? "Starting…" : "Start free trial"}
          </Button>
        </div>
      )}

      {(canPay ||
        (!access.canBuy &&
          !access.blocked &&
          !access.needsPosPlan &&
          !access.allowed)) && (
        <div
          className={
            canPay && terms.length > 0
              ? "grid grid-cols-2 gap-2"
              : "flex flex-wrap gap-2"
          }
        >
          {canPay && terms.length > 0
            ? terms.map((t) => {
                const best =
                  t.months === terms[terms.length - 1].months &&
                  terms.length > 1;
                return (
                  <button
                    type="button"
                    key={t.months}
                    onClick={() => onBuy(t.months)}
                    disabled={buy.isPending}
                    className={`relative flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
                      best
                        ? "border-primary bg-primary/10 hover:bg-primary/15"
                        : "border-border bg-card hover:bg-muted"
                    } ${terms.length % 2 === 1 && t === terms[terms.length - 1] ? "col-span-2" : ""}`}
                  >
                    {best && (
                      <span className="absolute top-2 right-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                        Popular
                      </span>
                    )}
                    <span className="text-xs font-medium text-muted-foreground">
                      {t.label}
                    </span>
                    <span className="text-lg font-semibold text-foreground tabular-nums">
                      {money(t.priceMinor)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {money(t.perMonthMinor)} / month
                    </span>
                    <span
                      className={`mt-2 text-xs font-semibold ${best ? "text-primary" : "text-foreground"}`}
                    >
                      {buy.isPending ? "Opening…" : "Buy now →"}
                    </span>
                  </button>
                );
              })
            : canPay && (
                <Button onClick={() => onBuy()} disabled={buy.isPending}>
                  {buy.isPending
                    ? "Opening…"
                    : access.allowed
                      ? `Renew · ${price}`
                      : `Unlock · ${price}`}
                </Button>
              )}
          {!access.canBuy && !access.blocked && !access.allowed && (
            <Button
              variant="outline"
              onClick={onRequest}
              disabled={request.isPending || request.isSuccess}
            >
              {request.isSuccess ? "Requested" : "Ask to turn on"}
            </Button>
          )}
        </div>
      )}
      {access.canBuy && !access.onlinePayments && (
        <Button
          variant="outline"
          className="self-start"
          onClick={onRequest}
          disabled={request.isPending || request.isSuccess}
        >
          {request.isSuccess ? "Requested" : "Ask to turn on"}
        </Button>
      )}

      {!access.inPlan && access.mode !== "FREE" && (
        <Link
          href="/settings/billing"
          className="flex items-center gap-2 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          <Package className="h-3.5 w-3.5" />
          Or switch to a POS + online store bundle plan (with free WhatsApp
          credit) in Settings → Billing
        </Link>
      )}
    </Card>
  );
}
