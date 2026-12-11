"use client";

import { Copy, ExternalLink, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { StorefrontAccessCard } from "@/components/storefront-admin/storefront-access";
import { StorefrontEditor } from "@/components/storefront-admin/storefront-editor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useSaveStorefront, useStorefront, useStorefrontStats } from "@/hooks/use-storefront";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

const noop = () => () => undefined;

export default function StorefrontPage() {
  const { data, isLoading, error } = useStorefront();
  const { data: stats } = useStorefrontStats();
  const save = useSaveStorefront();
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const [qrOpen, setQrOpen] = useState(false);

  if (isLoading) return <Skeleton className="h-[600px] rounded-xl" />;
  if (error || !data) {
    return <p className="text-sm text-destructive">{error instanceof ApiError ? error.message : "Could not load the online store"}</p>;
  }
  const url = `${origin}/s/${data.slug}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-tight text-foreground">Online store</h1>
          <p className="text-sm text-muted-foreground">
            Your own ordering website for delivery and takeaway — no commission, your customers, your brand
          </p>
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
          <Switch
            checked={data.storefront.published}
            disabled={save.isPending || (!data.storefront.published && !data.access.allowed)}
            onCheckedChange={(v) =>
              save.mutate(
                { published: v },
                {
                  onSuccess: () => toast.success(v ? "Your store is live" : "Store taken offline"),
                  onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not update"),
                },
              )
            }
          />
          <span className="font-medium">{data.live ? "Live" : data.storefront.published ? "Published (locked)" : "Offline"}</span>
        </label>
      </div>

      <StorefrontAccessCard access={data.access} />

      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <Card className="flex flex-col gap-2 p-4">
          <span className="text-xs font-medium text-muted-foreground">Store link</span>
          <span className="truncate font-mono text-sm text-foreground">{url}</span>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"))}
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </Button>
            <a href={data.live ? url : "/storefront-preview"} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline" className="gap-1.5">
                <ExternalLink className="h-3.5 w-3.5" /> {data.live ? "Open" : "Preview"}
              </Button>
            </a>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setQrOpen(true)}>
              <QrCode className="h-3.5 w-3.5" /> QR code
            </Button>
          </div>
        </Card>
        {[
          ["Orders (30 days)", stats ? stats.orders.toLocaleString("en-IN") : "—"],
          ["Online sales", stats ? formatCurrency(stats.sales) : "—"],
          ["Customers", stats ? stats.customers.toLocaleString("en-IN") : "—"],
        ].map(([l, v]) => (
          <Card key={l} className="flex flex-col gap-1 p-4">
            <span className="text-xs font-medium text-muted-foreground">{l}</span>
            <span className="text-2xl font-semibold tabular-nums">{v}</span>
          </Card>
        ))}
      </div>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Scan to order online</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="rounded-xl bg-white p-4">
              <QRCodeSVG value={url} size={220} />
            </div>
            <p className="text-center text-sm text-muted-foreground">
              Print it on menus, bags and flyers. Use your browser&apos;s print to save it.
            </p>
            <Button variant="outline" onClick={() => window.print()}>
              Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <StorefrontEditor key={data.storefront.template + String(data.storefront.published)} data={data} origin={origin} />
    </div>
  );
}
