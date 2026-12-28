"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { BillReasonMode, UpdateBillControlsDto } from "@nodedr-restaurant/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useBillControls, useUpdateBillControls } from "@/hooks/use-bill-controls";

const REASON_OPTIONS: { value: BillReasonMode; label: string }[] = [
  { value: "none", label: "Never" },
  { value: "staff", label: "Staff only (not owner / approvers)" },
  { value: "everyone", label: "Everyone" },
];

/**
 * Settings > Bill controls (owner / administrator). Safeguards against a bill
 * being emptied or closed at ₹0 at the counter. All off until switched on, for
 * this restaurant only.
 */
export function BillControlsCard() {
  const { data } = useBillControls();
  const update = useUpdateBillControls();
  const [limit, setLimit] = useState<string | null>(null);
  if (!data) return null;
  const save = (dto: UpdateBillControlsDto) =>
    update.mutate(dto, {
      onSuccess: () => toast.success("Saved"),
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save"),
    });
  const limitText = limit ?? (data.maxDiscountPercent == null ? "" : String(data.maxDiscountPercent));
  const limitValue = limitText.trim() === "" ? null : Number(limitText);
  const limitOk = limitValue == null || (limitValue >= 0 && limitValue <= 100);
  const limitDirty = limitValue !== data.maxDiscountPercent;

  const row = (id: string, title: string, help: string, checked: boolean, key: keyof UpdateBillControlsDto) => (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={id}>{title}</Label>
        <p className="text-xs text-muted-foreground">{help}</p>
      </div>
      <Switch id={id} checked={checked} disabled={update.isPending} onCheckedChange={(v) => save({ [key]: v })} />
    </div>
  );

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="flex items-center gap-2 text-[18px] font-medium text-foreground">
          <ShieldCheck className="h-5 w-5 text-primary" /> Bill controls
        </h2>
        <p className="text-sm text-muted-foreground">
          Stop staff from removing dishes or closing bills at ₹0 after the food has gone out. When one of these applies,
          the owner, an administrator or a role with &ldquo;Approve Removed Items, ₹0 Bills &amp; Big Discounts&rdquo;
          can do it directly; anyone else needs one of them to enter their PIN or password on the spot. Everything is
          listed in Reports &gt; Removed items &amp; bill changes. Only this restaurant is affected.
        </p>
      </div>
      {row(
        "bc-after-kot",
        "Approval to remove or reduce a dish after its KOT",
        "Once a dish was sent to the kitchen, printed on a counter slip or on a bill. Before that, edits stay free.",
        data.protectAfterKot,
        "protectAfterKot",
      )}
      {row(
        "bc-zero",
        "Approval to close a bill at ₹0",
        "A bill settled with nothing collected (all discounted, or paid ₹0). Food-app orders are not affected.",
        data.blockZeroBill,
        "blockZeroBill",
      )}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="bc-limit">Approval for a discount above (%)</Label>
          <Input
            id="bc-limit"
            type="number"
            min="0"
            max="100"
            step="1"
            inputMode="decimal"
            className="w-36"
            placeholder="No limit"
            value={limitText}
            onChange={(e) => setLimit(e.target.value)}
          />
        </div>
        <Button
          disabled={!limitDirty || !limitOk || update.isPending}
          onClick={() => save({ maxDiscountPercent: limitValue })}
        >
          Save
        </Button>
        <p className="basis-full text-xs text-muted-foreground">
          The discount typed at checkout (and &ldquo;rest as discount&rdquo;). Your own offers and happy hours don&rsquo;t
          count. Leave empty for no limit.
        </p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
        <Label>Ask for a reason when a dish is removed or reduced</Label>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ask for a reason">
          {REASON_OPTIONS.map((o) => (
            <Button
              key={o.value}
              type="button"
              size="sm"
              role="radio"
              aria-checked={data.reasonFor === o.value}
              variant={data.reasonFor === o.value ? "default" : "outline"}
              disabled={update.isPending}
              onClick={() => save({ reasonFor: o.value })}
            >
              {o.label}
            </Button>
          ))}
        </div>
      </div>
      {row(
        "bc-notify",
        "Notify the owner",
        "A bell notification to the owner and approvers when a dish is removed after its KOT or a bill needed approval.",
        data.notifyOwner,
        "notifyOwner",
      )}
    </Card>
  );
}
