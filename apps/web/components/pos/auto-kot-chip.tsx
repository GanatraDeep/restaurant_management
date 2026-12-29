"use client";

import { Printer } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAutoPrintRole, useAutoPrintStatus, useKotAutoPrintSetting } from "@/hooks/use-kot-auto-print";
import { cn } from "@/lib/utils";

/**
 * Where KOTs print, at a glance on the POS: on this device (its auto-print is
 * on), on the printer PC (another device has it on and is online), or not
 * automatically at all. The switch turns auto-print on for this device, the
 * one the KOT printer is plugged into.
 */
export function AutoKotChip({ branchId }: { branchId: string | null }) {
  const { enabled, setEnabled } = useKotAutoPrintSetting(branchId);
  const { data: status } = useAutoPrintStatus(branchId);
  const { standbyFor } = useAutoPrintRole(branchId);
  const elsewhere = !enabled && !!status?.printerOnline;
  const text = standbyFor
    ? "Auto KOT: standby"
    : enabled
      ? "Auto KOT: this device"
      : elsewhere
        ? "Auto KOT: printer PC online"
        : "Auto KOT off";
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium",
        enabled || elsewhere ? "border-success/40 bg-success/10 text-foreground" : "border-border text-muted-foreground",
      )}
      title={
        standbyFor
          ? `${standbyFor} prints the KOTs. This device only takes over if that one goes offline.`
          : enabled
          ? "Every new KOT (POS, phones, table QR, online) prints on this device"
          : elsewhere
            ? "Orders from this device print their KOT on the PC with the printer"
            : "Turn on for the device the KOT printer is plugged into"
      }
    >
      <Printer className="h-3.5 w-3.5" aria-hidden />
      <span>{text}</span>
      {!elsewhere && (
        <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Auto-print KOTs on this device" />
      )}
    </div>
  );
}
