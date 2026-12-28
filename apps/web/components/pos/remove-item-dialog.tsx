"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRemoveOrderItem } from "@/hooks/use-orders";
import { useBillControls } from "@/hooks/use-bill-controls";
import { ApiError } from "@/lib/api";
import { correctionMessage, openCorrectionKotPrint } from "@/lib/print";

const REASONS = ["Guest changed mind", "Wrong item", "Out of stock"];

/** Take one saved item off an unpaid bill, so another can be added to the same bill. */
export function RemoveItemDialog({
  branchId,
  orderId,
  item,
  onlyItem = false,
  onOpenChange,
}: {
  branchId: string | null;
  orderId: string;
  item: { id: string; nameSnapshot: string; quantity: number } | null;
  /** The last item on the bill: the bill stays open at ₹0 for a replacement. */
  onlyItem?: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState("");
  const remove = useRemoveOrderItem(branchId);
  // The restaurant's bill controls may ask for a reason (Settings > Bill controls).
  const { data: controls } = useBillControls();
  const reasonNeeded =
    controls?.reasonFor === "everyone" || (controls?.reasonFor === "staff" && !controls.canApprove);

  const close = (open: boolean) => {
    if (!open) setReason("");
    onOpenChange(open);
  };

  const confirm = () => {
    if (!item) return;
    remove.mutate(
      { orderId, itemId: item.id, reason: reason.trim() || undefined, keepOpen: onlyItem },
      {
        onSuccess: (res) => {
          const c = res.kitchenCorrection;
          if (c && branchId) {
            // Stays up long enough to tap; nothing prints unless staff ask.
            toast(correctionMessage(c), {
              duration: 20000,
              action: { label: "Print correction KOT", onClick: () => void openCorrectionKotPrint(orderId, branchId, c) },
            });
          } else {
            toast.success(`${item.nameSnapshot} removed from the bill`);
          }
          close(false);
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not remove the item"),
      },
    );
  };

  return (
    <Dialog open={!!item} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Remove {item?.quantity && item.quantity > 1 ? `${item.quantity} × ` : ""}
            {item?.nameSnapshot}?
          </DialogTitle>
          <DialogDescription>
            {onlyItem
              ? "It is the only item, so the bill stays open at ₹0 — add the new item and save to send it on the same bill. (To drop the whole order, use Cancel order instead.)"
              : "It comes off this bill and the kitchen ticket. The rest of the order stays as it is — add the new item and save to send it on the same bill."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="remove-reason">Reason {reasonNeeded ? "(required)" : "(optional)"}</Label>
          <Input
            id="remove-reason"
            value={reason}
            placeholder="Why is it removed?"
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <Button key={r} type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setReason(r)}>
                {r}
              </Button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Keep item
          </Button>
          <Button type="button" variant="destructive" onClick={confirm} disabled={remove.isPending || (reasonNeeded && !reason.trim())}>
            {remove.isPending ? "Removing…" : "Remove item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
