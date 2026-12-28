"use client";

import { Plus, RotateCcw, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePaidBillActions } from "@/hooks/use-bill-controls";
import { formatCurrency } from "@/lib/format";

const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
  { value: "UPI", label: "UPI" },
  { value: "WALLET", label: "Wallet" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "OTHER", label: "Other" },
];
const FIXED = new Set(["GIFT_CARD", "STORE_CREDIT", "AGGREGATOR"]);

type Pay = { method: string; amount: string };

/** Owner / administrator: change how a paid bill was paid, or reopen it. */
export function PaidBillActions({
  branchId,
  order,
  onReopened,
}: {
  branchId: string | null;
  order: { id: string; orderNumber: string; payments: { method: string; amount: string | number }[] };
  onReopened: () => void;
}) {
  const { editPayments, reopen } = usePaidBillActions(branchId);
  const [payOpen, setPayOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [rows, setRows] = useState<Pay[]>([]);
  const [reason, setReason] = useState("");
  const paid = order.payments.reduce((s, p) => s + Number(p.amount), 0);
  const fixed = order.payments.some((p) => FIXED.has(p.method));
  const sum = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const matches = Math.abs(sum - paid) < 0.01 && rows.every((r) => Number(r.amount) > 0);

  const openPay = () => {
    setRows(order.payments.map((p) => ({ method: p.method, amount: String(Number(p.amount)) })));
    setReason("");
    setPayOpen(true);
  };
  const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");

  return (
    <>
      <div className="flex gap-2">
        {!fixed && (
          <Button variant="outline" className="h-10 flex-1" onClick={openPay}>
            <Wallet className="mr-1.5 h-4 w-4" /> Change payment
          </Button>
        )}
        <Button
          variant="outline"
          className="h-10 flex-1"
          onClick={() => {
            setReason("");
            setReopenOpen(true);
          }}
        >
          <RotateCcw className="mr-1.5 h-4 w-4" /> Reopen bill
        </Button>
      </div>

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Change payment - #{order.orderNumber}</DialogTitle>
            <DialogDescription>
              Paid {formatCurrency(paid)}. Change the mode or split; the total stays the same. Saved in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <select
                  aria-label={`Payment ${i + 1} mode`}
                  className="h-10 flex-1 rounded-lg border border-input bg-background px-2 text-sm"
                  value={r.method}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, method: e.target.value } : x)))}
                >
                  {METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label={`Payment ${i + 1} amount`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className="w-28"
                  value={r.amount}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove payment ${i + 1}`}
                  disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => setRows([...rows, { method: "UPI", amount: String(Math.max(0, Math.round((paid - sum) * 100) / 100)) }])}
            >
              <Plus className="mr-1 h-4 w-4" /> Split
            </Button>
            <p className={matches ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>
              Total {formatCurrency(sum)} of {formatCurrency(paid)}
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pay-reason">Note (optional)</Label>
              <Input id="pay-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!matches || editPayments.isPending}
              onClick={() =>
                editPayments.mutate(
                  {
                    orderId: order.id,
                    payments: rows.map((r) => ({ method: r.method, amount: Number(r.amount) })),
                    reason: reason.trim() || undefined,
                  },
                  {
                    onSuccess: () => {
                      toast.success("Payment changed");
                      setPayOpen(false);
                    },
                    onError: err,
                  },
                )
              }
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reopen bill #{order.orderNumber}?</DialogTitle>
            <DialogDescription>
              It becomes an open bill again so you can change its items, then settle it again. Its payments of{" "}
              {formatCurrency(paid)} are removed (kept in the audit log), and the stock and loyalty points it took go
              back until it is settled again.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reopen-reason">Reason (optional)</Label>
            <Input id="reopen-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReopenOpen(false)}>
              Keep it paid
            </Button>
            <Button
              disabled={reopen.isPending}
              onClick={() =>
                reopen.mutate(
                  { orderId: order.id, reason: reason.trim() || undefined },
                  {
                    onSuccess: () => {
                      toast.success(`Bill #${order.orderNumber} reopened`);
                      setReopenOpen(false);
                      onReopened();
                    },
                    onError: err,
                  },
                )
              }
            >
              Reopen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
