"use client";

import { Info, ListChecks, Pencil, Plus, Store, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import type { AggregatorAccountDto } from "@nodedr-restaurant/types";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { AppMenuDialog } from "@/components/food-apps/app-menu-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { FOOD_APP_DISCLAIMER, useDeleteFoodApp, useFoodApps, useSaveFoodApp, type FoodApp } from "@/hooks/use-food-apps";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

const SUGGESTIONS = [
  { name: "Zomato", color: "#e23744" },
  { name: "Swiggy", color: "#fc8019" },
  { name: "Magicpin", color: "#7b2fbe" },
  { name: "ONDC", color: "#1c75bc" },
];

const BLANK: AggregatorAccountDto = {
  name: "",
  commissionPct: 25,
  gstOnCommission: true,
  fixedFee: 0,
  gstByAggregator: true,
  hideBillPrices: false,
  color: null,
  isActive: true,
};

function AppForm({
  branchId,
  initial,
  onClose,
}: {
  branchId: string | null;
  initial: FoodApp | null;
  onClose: () => void;
}) {
  const save = useSaveFoodApp(branchId);
  const [form, setForm] = useState<AggregatorAccountDto>(
    initial
      ? {
          name: initial.name,
          commissionPct: initial.commissionPct,
          gstOnCommission: initial.gstOnCommission,
          fixedFee: initial.fixedFee,
          gstByAggregator: initial.gstByAggregator,
          hideBillPrices: initial.hideBillPrices,
          color: initial.color,
          isActive: initial.isActive,
        }
      : BLANK,
  );
  const [pct, setPct] = useState(String(form.commissionPct));
  const [fee, setFee] = useState(String(form.fixedFee));
  const set = (patch: Partial<AggregatorAccountDto>) => setForm((f) => ({ ...f, ...patch }));

  const submit = () => {
    const commissionPct = Number(pct);
    const fixedFee = Number(fee || 0);
    if (!form.name.trim()) return toast.error("Enter the app's name");
    if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 100)
      return toast.error("Commission must be between 0 and 100%");
    if (!Number.isFinite(fixedFee) || fixedFee < 0) return toast.error("Check the fee per order");
    save.mutate(
      { id: initial?.id, dto: { ...form, name: form.name.trim(), commissionPct, fixedFee } },
      {
        onSuccess: () => {
          toast.success(initial ? "Saved" : `${form.name.trim()} added`);
          onClose();
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? `Edit ${initial.name}` : "Add a food app"}</DialogTitle>
          <DialogDescription>What the app charges you, so reports show what you should receive.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {!initial && (
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => set({ name: s.name, color: s.color })}
                  className="rounded-full border border-border px-3 py-1 text-xs font-medium hover:bg-secondary"
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fa-name">Name</Label>
              <Input id="fa-name" maxLength={40} value={form.name} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fa-color">Colour</Label>
              <input
                id="fa-color"
                type="color"
                className="h-9 w-14 cursor-pointer rounded-lg border border-input bg-background p-1"
                value={form.color ?? "#6b7280"}
                onChange={(e) => set({ color: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fa-pct">Commission %</Label>
              <Input id="fa-pct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fa-fee">Fixed fee per order</Label>
              <Input id="fa-fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
            </div>
          </div>
          <Toggle
            label="18% GST on the commission"
            hint="The app adds GST to its commission and fee, and takes it from your payout."
            checked={form.gstOnCommission}
            onChange={(v) => set({ gstOnCommission: v })}
          />
          <Toggle
            label="App pays the bill's GST"
            hint="Food apps collect and pay the 5% GST on restaurant orders (section 9(5)), so it is not paid out to you."
            checked={form.gstByAggregator}
            onChange={(v) => set({ gstByAggregator: v })}
          />
          <Toggle
            label="Print bills without prices"
            hint="The bill for this app's orders prints as a packing slip: items and quantities only."
            checked={form.hideBillPrices}
            onChange={(v) => set({ hideBillPrices: v })}
          />
          <Toggle
            label="Show on the POS"
            hint="Switch off to stop taking orders for this app; its past orders stay in reports."
            checked={form.isActive}
            onChange={(v) => set({ isActive: v })}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} className="mt-1" />
    </label>
  );
}

export default function FoodAppsSettingsPage() {
  const { branchId } = useBranch();
  const { data: apps, isLoading, isError, error, refetch } = useFoodApps(branchId);
  const remove = useDeleteFoodApp(branchId);
  const [editing, setEditing] = useState<FoodApp | "new" | null>(null);
  const [menuFor, setMenuFor] = useState<FoodApp | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">Restaurant, branch, and staff configuration</p>
      </div>
      <SettingsTabs />

      <Card className="flex max-w-3xl flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Food apps</h2>
            <p className="text-sm text-muted-foreground">
              The apps you sell on and what each one charges. Each app gets a button on the POS next to Takeaway and
              Delivery, its own menu prices, and a payout report.
            </p>
          </div>
          <Button className="gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add app
          </Button>
        </div>
        <p className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2 text-xs text-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {FOOD_APP_DISCLAIMER}
        </p>
      </Card>

      <Card className="flex max-w-3xl flex-col divide-y divide-border p-2">
        {isLoading ? (
          <Skeleton className="m-4 h-12" />
        ) : isError ? (
          <QueryError error={error} what="food apps" onRetry={() => void refetch()} className="m-4" />
        ) : apps && apps.length > 0 ? (
          apps.map((a) => {
            const custom = a.prices.filter((p) => p.price != null).length;
            const off = a.prices.filter((p) => !p.isAvailable).length;
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ background: a.color || "var(--primary)" }}
                >
                  <Store className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={a.isActive ? "font-semibold" : "font-semibold text-muted-foreground"}>
                    {a.name}
                    {!a.isActive && <span className="ml-2 text-xs font-normal">(off)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {a.commissionPct}% commission{a.gstOnCommission ? " + 18% GST" : ""}
                    {a.fixedFee > 0 ? ` · ${formatCurrency(a.fixedFee)} per order` : ""}
                    {a.gstByAggregator ? " · app pays GST" : ""}
                    {a.hideBillPrices ? " · bill without prices" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {custom > 0 ? `${custom} app price${custom === 1 ? "" : "s"}` : "Menu prices"}
                    {off > 0 ? ` · ${off} item${off === 1 ? "" : "s"} off` : ""} · {a.orderCount} order{a.orderCount === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setMenuFor(a)}>
                    <ListChecks className="h-4 w-4" /> Menu
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${a.name}`}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => {
                      const msg =
                        a.orderCount > 0
                          ? `${a.name} has orders, so it will be switched off (kept for reports). Continue?`
                          : `Remove ${a.name}?`;
                      if (!window.confirm(msg)) return;
                      remove.mutate(a.id, {
                        onSuccess: (r) => toast.success(r.deleted ? `${a.name} removed` : `${a.name} switched off`),
                        onError: (e) => toast.error(errMsg(e)),
                      });
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })
        ) : (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No food apps yet. Add Zomato, Swiggy or any app you sell on.
          </p>
        )}
      </Card>

      <p className="max-w-3xl text-sm text-muted-foreground">
        What each app should pay and what it did pay:{" "}
        <Link href="/reports/food-apps" className="font-medium text-primary underline-offset-4 hover:underline">
          Food app payouts
        </Link>
      </p>

      {editing && <AppForm branchId={branchId} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {menuFor && <AppMenuDialog branchId={branchId} app={menuFor} onClose={() => setMenuFor(null)} />}
    </div>
  );
}
