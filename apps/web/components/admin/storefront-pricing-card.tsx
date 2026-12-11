"use client";

import { STOREFRONT_PRICING } from "@nodedr-restaurant/types";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type AdminPlatformSettings, useUpdateAdminSettings } from "@/hooks/use-admin";
import { ApiError } from "@/lib/api";

type Mode = keyof typeof STOREFRONT_PRICING;

/**
 * How restaurants get the online store: free for all, turned on by hand,
 * a one-time payment or a monthly subscription. A plan whose feature list
 * mentions "storefront" always includes it, whatever is chosen here.
 */
export function StorefrontPricingCard({ settings }: { settings: AdminPlatformSettings }) {
  const update = useUpdateAdminSettings();
  const [mode, setMode] = useState<Mode>(settings.storefrontMode);
  const [price, setPrice] = useState((settings.storefrontPriceMinor / 100).toString());
  const paid = mode === "ONE_TIME" || mode === "MONTHLY";

  const save = () =>
    update.mutate(
      {
        storefrontMode: mode,
        storefrontPriceMinor: Math.max(0, Math.round((Number(price) || 0) * 100)),
      },
      {
        onSuccess: () => toast.success("Online store pricing saved"),
        onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save"),
      },
    );

  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Online store (restaurant website)</h2>
        <p className="text-sm text-muted-foreground">
          How restaurants unlock their ordering website at /s/&lt;name&gt;. Plans that list &ldquo;Online storefront&rdquo; as
          a feature always include it. You can also turn it on or off for one restaurant in Admin → Restaurants.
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
      <div className="flex flex-wrap items-end gap-3">
        {paid && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sf-price">{mode === "MONTHLY" ? "Price per month (₹)" : "One-time price (₹)"}</Label>
            <Input id="sf-price" className="w-32" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
        )}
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
