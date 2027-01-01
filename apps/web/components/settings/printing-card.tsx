"use client";

import { T, tr } from "@/lib/i18n/context";

import { Bluetooth, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AutoPrintToggle } from "@/components/kds/auto-print-toggle";
import { Card } from "@/components/ui/card";
import { useBranch } from "@/hooks/use-branch";
import { androidApp, getPaperWidth, openAppPrinterSettings, openSampleKotPrint, setPaperWidth } from "@/lib/print";
import { DesktopPrinters } from "@/components/settings/desktop-printers";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";

const STEPS = [
  "Install your receipt printer on this computer or tablet with its own driver, and print the printer's self-test once to check it works.",
  'In the driver settings, set the paper to your roll (80 mm or 58 mm — and pick the same below) and turn "Darkness" / "Density" up if the print is light.',
  "Press Print a test KOT. In the print dialog pick the receipt printer, set Margins to None and Scale to 100% (Default), and turn off Headers and footers.",
  "The browser remembers these choices, so later KOTs and bills only need one click on Print.",
];

/** Everything prints through the browser's print dialog — explain the one-time setup. */
export function PrintingCard() {
  const { branchId } = useBranch();
  // Only known in the browser (the desktop app adds its bridge to window).
  const [paper, setPaper] = useState<58 | 80>(80);
  const [app, setApp] = useState<ReturnType<typeof androidApp>>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPaper(getPaperWidth());
    setApp(androidApp());
  }, []);
  if (app) return <AndroidAppPrinting canOpenSettings={app.canOpenSettings} branchId={branchId} />;
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[18px] font-medium text-foreground"><T s={"Printing"} /></h2>
          <p className="text-sm text-muted-foreground">
            <T s={"KOTs, bills and receipts print through your browser to any printer connected to the device you’re using."} />
          </p>
        </div>
        <Button variant="outline" className="shrink-0" onClick={openSampleKotPrint}>
          <Printer className="h-4 w-4" />
          <T s={"Print a test KOT"} />
        </Button>
      </div>

      <ol className="flex flex-col gap-2 text-sm text-foreground">
        {STEPS.map((step, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium tabular-nums">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground"><T s={"Paper width on this device"} /></p>
          <p className="text-xs text-muted-foreground">
            <T s={"Pick 58 mm for small &ldquo;2 inch&rdquo; printers (EZO and most Bluetooth ones) so nothing is cut off on the right. Saved on this device only."} />
          </p>
        </div>
        <div role="radiogroup" aria-label={tr("Paper width")} className="flex shrink-0 rounded-lg border border-border p-0.5">
          {([80, 58] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={paper === w}
              onClick={() => {
                setPaperWidth(w);
                setPaper(w);
              }}
              className={cn(
                "h-9 rounded-md px-4 text-sm font-medium transition-colors",
                paper === w ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary",
              )}
            >
              {w} mm
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground"><T s={"Auto-print KOTs on this device"} /></p>
          <p className="text-xs text-muted-foreground">
            <T s={"Turn this on at the computer the kitchen printer is connected to. Every order’s KOT then prints as soon as it’s accepted (or arrives already accepted), from any Rasoi OS page — each KOT prints once, even if two devices have this on."} />
          </p>
        </div>
        <AutoPrintToggle branchId={branchId} />
      </div>

      <DesktopPrinters />
    </Card>
  );
}

/**
 * Inside the F Cartel Android app the printer is a Bluetooth one the app talks
 * to directly: no print dialog, no driver. Its setup lives in the app.
 */
function AndroidAppPrinting({ canOpenSettings, branchId }: { canOpenSettings: boolean; branchId: string | null }) {
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[18px] font-medium text-foreground"><T s={"Printing"} /></h2>
          <p className="text-sm text-muted-foreground">
            <T s={"This phone prints KOTs and bills straight to its Bluetooth printer, with no print dialog."} />
          </p>
        </div>
        <Button variant="outline" className="shrink-0" onClick={openSampleKotPrint}>
          <Printer className="h-4 w-4" />
          <T s={"Print a test KOT"} />
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground"><T s={"Bluetooth printer"} /></p>
          <p className="text-xs text-muted-foreground">
            <T s={"Pair the printer in the phone’s Bluetooth settings once, then pick it here and set the paper width (58 mm or 80 mm). The app reconnects to it by itself."} />
            {!canOpenSettings && " To open it, shake the phone twice."}
          </p>
        </div>
        {canOpenSettings ? (
          <Button className="shrink-0" onClick={openAppPrinterSettings}>
            <Bluetooth className="h-4 w-4" />
            <T s={"Printer settings"} />
          </Button>
        ) : (
          <p className="shrink-0 text-xs font-medium text-muted-foreground"><T s={"Shake the phone twice to open"} /></p>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground"><T s={"Auto-print KOTs on this device"} /></p>
          <p className="text-xs text-muted-foreground">
            <T s={"Turn this on if this phone stays by the kitchen printer: every order’s KOT prints as soon as it’s accepted — each KOT prints once, even if two devices have this on."} />
          </p>
        </div>
        <AutoPrintToggle branchId={branchId} />
      </div>
    </Card>
  );
}
