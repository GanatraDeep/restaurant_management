"use client";

import { Info } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { paymentBreakdown } from "@/lib/bill";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

type PaymentRow = { id: string; method: string; amount: string | number; createdAt?: string | null };

function formatWhen(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Each payment taken on a bill (time, method, amount) and what is still not paid. */
export function PaymentDetailsList({
  payments,
  total,
  className,
}: {
  payments: PaymentRow[];
  total: string | number;
  className?: string;
}) {
  const b = paymentBreakdown(payments, total);
  return (
    <ul className={cn("flex flex-col divide-y divide-border text-sm", className)}>
      {b.lines.map((l) => (
        <li key={l.id} className="flex items-baseline justify-between gap-3 py-2">
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground tabular-nums">{formatWhen(l.at)}</span>
            {l.label}
          </span>
          <span className="shrink-0 font-medium tabular-nums">{formatCurrency(l.amount)}</span>
        </li>
      ))}
      <li className="flex items-baseline justify-between gap-3 py-2">
        <span className={b.notPaid > 0 ? "font-medium text-warning" : "text-muted-foreground"}>Not paid</span>
        <span className={cn("shrink-0 font-medium tabular-nums", b.notPaid > 0 && "text-warning")}>
          {formatCurrency(b.notPaid)}
        </span>
      </li>
    </ul>
  );
}

/** Info icon that opens the "Part payment details" for an order. */
export function PaymentDetailsButton({
  orderNumber,
  payments,
  total,
  className,
}: {
  orderNumber?: string;
  payments: PaymentRow[];
  total: string | number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (payments.length === 0) return null;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("h-9 w-9 shrink-0 text-sky-600 dark:text-sky-400", className)}
        title="Part payment details"
        aria-label="Part payment details"
        onClick={() => setOpen(true)}
      >
        <Info className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Part payment details{orderNumber ? ` · #${orderNumber}` : ""}</DialogTitle>
          </DialogHeader>
          <PaymentDetailsList payments={payments} total={total} />
        </DialogContent>
      </Dialog>
    </>
  );
}
