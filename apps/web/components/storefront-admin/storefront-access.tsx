"use client";

import { CheckCircle2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type StorefrontAccess, useBuyStorefront, useRequestStorefront } from "@/hooks/use-storefront";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

/** Whether the store can go live, and how to unlock it (pay or ask the platform team). */
export function StorefrontAccessCard({ access }: { access: StorefrontAccess }) {
  const buy = useBuyStorefront();
  const request = useRequestStorefront();
  const price = formatCurrency(access.priceMinor / 100, access.currency);
  const until = access.paidUntil ? new Date(access.paidUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

  if (access.allowed && !access.canBuy) {
    return (
      <Card className="flex flex-row items-center gap-3 p-4 text-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        <span>
          Online store is available: <b>{access.reason}</b>
        </span>
      </Card>
    );
  }

  const onBuy = () =>
    buy.mutate(undefined, {
      onSuccess: (r) => r && toast.success("Payment received — your online store is unlocked"),
      onError: (e) => toast.error(e instanceof ApiError || e instanceof Error ? e.message : "Payment failed"),
    });
  const onRequest = () =>
    request.mutate(undefined, {
      onSuccess: () => toast.success("Request sent. We'll turn it on shortly."),
      onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not send the request"),
    });

  return (
    <Card className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        {access.allowed ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        )}
        <div>
          <div className="font-medium text-foreground">
            {access.allowed ? `Active${until ? ` until ${until}` : ""}` : "Not live yet"}
          </div>
          <div className="text-muted-foreground">
            {access.allowed
              ? `Renew for ${price} a month to keep it running.`
              : access.canBuy
                ? `Design it now; unlock it for ${price}${access.mode === "MONTHLY" ? " a month" : " one time"} to go live.`
                : `${access.reason}. You can design it now and publish once it's on.`}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {access.canBuy && access.onlinePayments ? (
          <Button onClick={onBuy} disabled={buy.isPending}>
            {buy.isPending ? "Opening…" : access.allowed ? `Renew · ${price}` : `Unlock · ${price}`}
          </Button>
        ) : (
          !access.blocked && (
            <Button variant="outline" onClick={onRequest} disabled={request.isPending || request.isSuccess}>
              {request.isSuccess ? "Requested" : "Ask to turn on"}
            </Button>
          )
        )}
      </div>
    </Card>
  );
}
