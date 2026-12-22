"use client";

import { STOREFRONT_PRICING } from "@nodedr-restaurant/types";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { type AdminPlatformSettings, useUpdateAdminSettings } from "@/hooks/use-admin";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

type Mode = keyof typeof STOREFRONT_PRICING;
type TermRow = { months: string; price: string };

const termName = (m: number) => (m % 12 === 0 ? `${m / 12} year${m === 12 ? "" : "s"}` : `${m} month${m === 1 ? "" : "s"}`);

/**
 * How restaurants get the online store: free for all, turned on by hand,
 * a one-time payment, a monthly subscription, or a monthly price sold as
 * fixed terms (6 months / 1 year…) on top of the POS plan. A plan whose
 * feature list mentions "storefront" (a bundle) always includes it.
 */
export function StorefrontPricingCard({ settings }: { settings: AdminPlatformSettings }) {
  const update = useUpdateAdminSettings();
  const [mode, setMode] = useState<Mode>(settings.storefrontMode);
  const [price, setPrice] = useState((settings.storefrontPriceMinor / 100).toString());
  const [terms, setTerms] = useState<TermRow[]>(
    (settings.storefrontTerms?.length ? settings.storefrontTerms : [{ months: 6 }, { months: 12 }]).map((t) => ({
      months: String(t.months),
      price: t.priceMinor ? String(t.priceMinor / 100) : "",
    })),
  );
  const [trialDays, setTrialDays] = useState(String(settings.storefrontTrialDays ?? 30));
  const [needsPlan, setNeedsPlan] = useState(settings.storefrontNeedsPlan ?? true);
  const paid = mode === "ONE_TIME" || mode === "MONTHLY" || mode === "TERMS";
  const monthly = Number(price) || 0;

  const save = () => {
    const parsedTerms = terms
      .filter((t) => t.months.trim())
      .map((t) => ({
        months: Math.round(Number(t.months)),
        priceMinor: t.price.trim() ? Math.round(Number(t.price) * 100) : null,
      }));
    if (mode === "TERMS") {
      if (!parsedTerms.length) return toast.error("Add at least one term (e.g. 6 months)");
      if (parsedTerms.some((t) => !Number.isInteger(t.months) || t.months < 1 || t.months > 60))
        return toast.error("Term lengths are 1–60 months");
      if (parsedTerms.some((t) => t.priceMinor !== null && !(t.priceMinor > 0)))
        return toast.error("A term price must be more than 0 (or leave it blank)");
    }
    const days = Math.round(Number(trialDays) || 0);
    update.mutate(
      {
        storefrontMode: mode,
        storefrontPriceMinor: Math.max(0, Math.round(monthly * 100)),
        ...(mode === "TERMS" ? { storefrontTerms: parsedTerms } : {}),
        storefrontTrialDays: Math.min(365, Math.max(0, days)),
        storefrontNeedsPlan: needsPlan,
      },
      {
        onSuccess: () => toast.success("Online store pricing saved"),
        onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save"),
      },
    );
  };

  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Online store (restaurant website)</h2>
        <p className="text-sm text-muted-foreground">
          How restaurants unlock their ordering website at /s/&lt;name&gt;. Plans that list &ldquo;Online storefront&rdquo; as
          a feature (bundles) always include it. You can also turn it on or off for one restaurant in Admin → Restaurants.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(STOREFRONT_PRICING) as Mode[]).map((m) => (
          <label
            key={m}
            className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm ${
              mode === m ? "border-primary bg-primary/5" : "border-border"
            }`}
          >
            <input type="radio" name="sf-mode" checked={mode === m} onChange={() => setMode(m)} className="mt-0.5" />
            <span>{STOREFRONT_PRICING[m]}</span>
          </label>
        ))}
      </div>

      {paid && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sf-price">{mode === "ONE_TIME" ? "One-time price (₹)" : "Price per month (₹)"}</Label>
          <Input id="sf-price" className="w-32" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
      )}

      {mode === "TERMS" && (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <p className="text-sm font-medium text-foreground">Terms on sale</p>
          <p className="text-xs text-muted-foreground">
            Owners can only buy these lengths. Leave the price blank to charge the monthly price × months, or set a
            price for a discount.
          </p>
          {terms.map((t, i) => {
            const months = Number(t.months) || 0;
            const auto = monthly * months;
            return (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`sf-term-m-${i}`} className="text-xs">
                    Months
                  </Label>
                  <Input
                    id={`sf-term-m-${i}`}
                    className="w-20"
                    inputMode="numeric"
                    value={t.months}
                    onChange={(e) => setTerms((ts) => ts.map((x, k) => (k === i ? { ...x, months: e.target.value } : x)))}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`sf-term-p-${i}`} className="text-xs">
                    Price (₹)
                  </Label>
                  <Input
                    id={`sf-term-p-${i}`}
                    className="w-32"
                    inputMode="decimal"
                    placeholder={auto > 0 ? String(auto) : "auto"}
                    value={t.price}
                    onChange={(e) => setTerms((ts) => ts.map((x, k) => (k === i ? { ...x, price: e.target.value } : x)))}
                  />
                </div>
                <span className="pb-2 text-xs text-muted-foreground">
                  {months > 0 ? `${termName(months)} · ${formatCurrency(Number(t.price) || auto)}` : ""}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  aria-label={`Remove term ${i + 1}`}
                  onClick={() => setTerms((ts) => ts.filter((_, k) => k !== i))}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
          {terms.length < 6 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 self-start"
              onClick={() => setTerms((ts) => [...ts, { months: "", price: "" }])}
            >
              <Plus className="h-4 w-4" /> Add term
            </Button>
          )}
          <label className="mt-1 flex items-center justify-between gap-4 text-sm">
            <span>
              <span className="font-medium text-foreground">Top-up on the POS plan</span>
              <span className="block text-xs text-muted-foreground">
                When subscriptions are required, owners can only buy it while their POS plan is active.
              </span>
            </span>
            <Switch checked={needsPlan} onCheckedChange={setNeedsPlan} />
          </label>
        </div>
      )}

      {paid && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sf-trial">Free trial (days, 0 = none)</Label>
          <Input id="sf-trial" className="w-24" inputMode="numeric" value={trialDays} onChange={(e) => setTrialDays(e.target.value)} />
          <p className="text-xs text-muted-foreground">
            Every restaurant — new or existing — can start it once by itself from Online store. They are told up front
            that they must buy a term when it ends.
          </p>
        </div>
      )}

      <div>
        <Button onClick={save} disabled={update.isPending}>
          Save
        </Button>
      </div>
      {paid && !settings.razorpayConfigured && (
        <p className="text-xs text-muted-foreground">
          Razorpay isn&rsquo;t set up, so restaurants will see &ldquo;Ask to turn on&rdquo; instead of a pay button.
        </p>
      )}
    </Card>
  );
}
