"use client";

import { ArrowLeft, CheckCircle2, Printer, Store } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { QueryError } from "@/components/ui/query-error";
import { useFoodApps, type FoodApp } from "@/hooks/use-food-apps";
import { useBillPrint } from "@/hooks/use-kot-auto-print";
import { useBillPreview, useCheckoutOrder, type CreatedOrder } from "@/hooks/use-orders";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { useNoteToast, StatusNote } from "@/components/ui/status-note";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** What the app should pay for a bill: mirrors the server's split (split.ts). */
export function estimateAppSplit(bill: { totalDue: number; taxAmount: number; tipAmount: number }, app: FoodApp) {
  const invoice = round2(bill.totalDue - bill.tipAmount);
  const food = round2(invoice - bill.taxAmount);
  const commission = round2((food * app.commissionPct) / 100);
  const commissionTax = app.gstOnCommission ? round2(commission * 0.18) : 0;
  const fee = round2(app.fixedFee);
  const taxRetained = app.gstByAggregator ? round2(bill.taxAmount) : 0;
  const payout = round2(invoice - taxRetained - commission - commissionTax - fee);
  return { invoice, commission, commissionTax, fee, taxRetained, payout };
}

/**
 * Settling a food-app order: nothing is collected at the counter. The app
 * has the guest's money; this records the order as paid via the app, with
 * what the app keeps and what it should pay out.
 */
export function FoodAppCheckout({
  order,
  branchId,
  onDone,
  onBack,
}: {
  order: CreatedOrder;
  branchId: string | null;
  onDone: () => void;
  onBack?: () => void;
}) {
  const { data: apps } = useFoodApps(branchId);
  const app = apps?.find((a) => a.id === order.aggregatorAccountId);
  const preview = useBillPreview(branchId, order.id, {});
  const bill = preview.data;
  const checkout = useCheckoutOrder(branchId);
  const sendBill = useBillPrint(branchId);
  const { note, clear, toast } = useNoteToast();
  const [paid, setPaid] = useState(false);
  const requestId = useRef(crypto.randomUUID());
  const appName = app?.name ?? order.aggregatorAccount?.name ?? "the app";
  const split = bill && app ? estimateAppSplit(bill, app) : null;

  const settle = () => {
    if (!bill) return;
    checkout.mutate(
      {
        orderId: order.id,
        dto: {
          payments: bill.balanceDue > 0 ? [{ method: "AGGREGATOR", amount: bill.balanceDue }] : [],
          requestId: requestId.current,
        },
      },
      {
        onSuccess: () => {
          setPaid(true);
          toast.success(`Order #${order.orderNumber} settled · paid via ${appName}`);
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not settle the order"),
      },
    );
  };

  if (paid) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <CheckCircle2 className="h-12 w-12 text-success" />
        <p className="text-lg font-semibold">Paid via {appName}</p>
        <p className="text-sm text-muted-foreground">
          Order #{order.orderNumber}
          {order.aggregatorRef ? ` · ${appName} #${order.aggregatorRef}` : ""}
        </p>
        {split && (
          <p className="text-sm text-muted-foreground">
            Expected payout <span className="font-semibold text-foreground">{formatCurrency(split.payout)}</span>
          </p>
        )}
        <div className="flex gap-2">
          <Button variant="outline" className="gap-1.5" onClick={() => void sendBill(order.id)}>
            <Printer className="h-4 w-4" /> {app?.hideBillPrices ? "Print packing slip" : "Print bill"}
          </Button>
          <Button onClick={onDone}>New order</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <StatusNote note={note} onClear={clear} />
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="h-9 gap-1 pl-2" onClick={onBack ?? onDone}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <p className="min-w-0 flex-1 truncate text-right text-sm font-semibold">
          Order #{order.orderNumber}
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-border p-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
          style={{ background: app?.color || "var(--primary)" }}
        >
          <Store className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{appName}</p>
          <p className="text-xs text-muted-foreground">
            {order.aggregatorRef ? `App order #${order.aggregatorRef}` : "No app order ID entered"}
          </p>
        </div>
      </div>

      {preview.isError ? (
        <QueryError error={preview.error} what="the bill" onRetry={() => void preview.refetch()} />
      ) : (
        <div className="flex flex-col gap-1.5 rounded-xl bg-secondary/50 p-3 text-sm">
          <Row label="Bill total" value={bill ? formatCurrency(bill.totalDue) : "…"} strong />
          {split && (
            <>
              {split.taxRetained > 0 && <Row label={`GST paid by ${appName}`} value={`− ${formatCurrency(split.taxRetained)}`} />}
              <Row label={`Commission (${app?.commissionPct ?? 0}%)`} value={`− ${formatCurrency(split.commission)}`} />
              {split.commissionTax > 0 && <Row label="GST on commission (18%)" value={`− ${formatCurrency(split.commissionTax)}`} />}
              {split.fee > 0 && <Row label="Fee per order" value={`− ${formatCurrency(split.fee)}`} />}
              <div className="my-1 border-t border-border" />
              <Row label="Expected payout" value={formatCurrency(split.payout)} strong />
            </>
          )}
        </div>
      )}

      <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-foreground">
        Nothing is collected at the counter: {appName} has taken the guest&apos;s payment. The payout is an estimate;
        record what {appName} actually pays under Reports → Food app payouts.
      </p>

      <div className="mt-auto flex flex-col gap-2">
        <Button variant="outline" className="gap-1.5" onClick={() => void sendBill(order.id)}>
          <Printer className="h-4 w-4" /> {app?.hideBillPrices ? "Print packing slip" : "Print bill"}
        </Button>
        <Button className="h-12 text-base" disabled={!bill || checkout.isPending} onClick={settle}>
          {checkout.isPending ? "Settling…" : `Settle · paid via ${appName}`}
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between font-semibold" : "flex justify-between text-muted-foreground"}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
