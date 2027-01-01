"use client";

import { FileBadge, Pencil, Phone, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { COMPLIANCE_KINDS, type ComplianceDto } from "@nodedr-restaurant/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useBranch } from "@/hooks/use-branch";
import { useCompliance, useSopActions, type ComplianceRow } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { T, dual, tr, useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import { NATIVE_SELECT } from "./ltext-field";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");
const d10 = (s: string | null) => (s ? s.slice(0, 10) : "");

const AMC_GROUPS = ["Equipment & Appliances", "Safety & Fire", "Pest Control & Deep Cleaning", "Licences & Compliance", "Insurance"];
const CYCLES: Record<string, string> = { NONE: "No fixed cycle", MONTHLY: "Every month", QUARTERLY: "Every 3 months", HALF_YEARLY: "Every 6 months", YEARLY: "Every year" };

function ComplianceDialog({ item, onClose }: { item?: ComplianceRow; onClose: () => void }) {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const { saveCompliance } = useSopActions(branchId);
  const [f, setF] = useState({
    kind: item?.kind ?? ("LICENCE" as ComplianceDto["kind"]),
    name: item?.name ?? "",
    number: item?.number ?? "",
    provider: item?.provider ?? "",
    providerPhone: item?.providerPhone ?? "",
    issuedOn: d10(item?.issuedOn ?? null),
    expiresOn: d10(item?.expiresOn ?? null),
    remindDays: String(item?.remindDays ?? 30),
    cost: item?.cost != null ? String(item.cost) : "",
    notes: item?.notes ?? "",
    group: item?.group ?? "",
    cycle: item?.cycle ?? "NONE",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = () => {
    if (!f.name.trim()) return toast.error(t("sop.lc.needName"));
    saveCompliance.mutate(
      {
        id: item?.id,
        dto: {
          kind: f.kind,
          name: f.name.trim(),
          number: f.number || undefined,
          provider: f.provider || undefined,
          providerPhone: f.providerPhone || undefined,
          issuedOn: f.issuedOn || null,
          expiresOn: f.expiresOn || null,
          remindDays: Math.max(1, Number(f.remindDays) || 30),
          cost: f.cost ? Number(f.cost) : null,
          notes: f.notes || undefined,
          group: f.group.trim() || undefined,
          cycle: f.cycle as ComplianceDto["cycle"],
        },
      },
      { onSuccess: () => { toast.success(t("sop.saved")); onClose(); }, onError: (e) => toast.error(errMsg(e)) },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{item ? t("sop.lc.edit") : t("sop.lc.new")}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            {t("sop.lc.kind")}
            <select className={NATIVE_SELECT} value={f.kind} onChange={set("kind")}>
              {COMPLIANCE_KINDS.map((k) => <option key={k} value={k}>{t(`sop.lc.k.${k}`)}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-name">{t("sop.lc.name")}</Label><Input id="lc-name" value={f.name} onChange={set("name")} placeholder={tr("FSSAI licence")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-num">{t("sop.lc.number")}</Label><Input id="lc-num" value={f.number} onChange={set("number")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-prov">{t("sop.lc.provider")}</Label><Input id="lc-prov" value={f.provider} onChange={set("provider")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-phone">{t("sop.lc.phone")}</Label><Input id="lc-phone" inputMode="tel" value={f.providerPhone} onChange={set("providerPhone")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-cost">{t("sop.lc.cost")}</Label><Input id="lc-cost" inputMode="decimal" value={f.cost} onChange={set("cost")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-iss">{t("sop.lc.issued")}</Label><Input id="lc-iss" type="date" value={f.issuedOn} onChange={set("issuedOn")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-exp">{t("sop.lc.expires")}</Label><Input id="lc-exp" type="date" value={f.expiresOn} onChange={set("expiresOn")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lc-rem">{t("sop.lc.remindDays")}</Label><Input id="lc-rem" inputMode="numeric" value={f.remindDays} onChange={set("remindDays")} /></div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lc-group"><T s={"Group"} /></Label>
            <Input id="lc-group" list="lc-groups" value={f.group} onChange={set("group")} placeholder={tr("Equipment & Appliances")} />
            <datalist id="lc-groups">{AMC_GROUPS.map((g) => <option key={g} value={g} />)}</datalist>
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            <T s={"Service / renewal cycle"} />
            <select className={NATIVE_SELECT} value={f.cycle} onChange={set("cycle")}>
              {Object.entries(CYCLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="lc-notes">{t("sop.lc.notes")}</Label><Textarea id="lc-notes" rows={2} value={f.notes} onChange={set("notes")} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button className="gap-1.5" onClick={save} disabled={saveCompliance.isPending}><Save className="h-4 w-4" /> {t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RenewDialog({ item, onClose }: { item: ComplianceRow; onClose: () => void }) {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const { renewCompliance } = useSopActions(branchId);
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const cyc = item.cycle && item.cycle !== "NONE" ? item.cycle : null;
  // With a cycle the next due date is worked out from today; it can still be typed.
  const [expiresOn, setExpiresOn] = useState(cyc ? "" : nextYear.toISOString().slice(0, 10));
  const [cost, setCost] = useState("");
  const today = new Date().toLocaleDateString("en-CA");
  const [doneOn, setDoneOn] = useState(today);
  const [note, setNote] = useState("");
  const history = item.history ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{t("sop.lc.renewTitle", { name: item.name })}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5"><Label htmlFor="rn-on">{dual("Done on", "किस दिन हुआ", " / ")}</Label><Input id="rn-on" type="date" max={today} value={doneOn} onChange={(e) => setDoneOn(e.target.value)} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="rn-exp">{t("sop.lc.newExpiry")}</Label><Input id="rn-exp" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
            {cyc && !expiresOn && <p className="text-xs text-muted-foreground"><T s={"Leave empty: next due"} />{" "}{CYCLES[cyc].toLowerCase()}{" "}<T s={"from the day it was done."} /></p>}
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="rn-cost">{t("sop.lc.cost")}</Label><Input id="rn-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="rn-note">{dual("Note", "नोट", " / ")}</Label><Input id="rn-note" placeholder="e.g. Filter changed, technician Ramesh" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          {history.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"><T s={"Done before"} /></p>
              <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border text-sm">
                {history.slice(0, 10).map((h) => (
                  <li key={h.at} className="px-2.5 py-1.5">
                    <b className="font-semibold">{new Date(`${h.on}T00:00:00`).toLocaleDateString()}</b>
                    <span className="text-muted-foreground"> · {h.byName}{h.cost != null ? ` · ₹${h.cost}` : ""}</span>
                    {h.note && <span className="block text-xs text-muted-foreground">{h.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            disabled={(!expiresOn && !cyc) || renewCompliance.isPending}
            onClick={() =>
              renewCompliance.mutate(
                { id: item.id, issuedOn: doneOn || undefined, expiresOn: expiresOn || undefined, cost: cost ? Number(cost) : undefined, note: note.trim() || undefined },
                { onSuccess: () => { toast.success(t("sop.lc.renewed")); onClose(); }, onError: (e) => toast.error(errMsg(e)) },
              )
            }
          >
            {t("sop.lc.markRenewed")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ComplianceTab() {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const { data, isLoading } = useCompliance(branchId, true);
  const { importCompliance, deleteCompliance } = useSopActions(branchId);
  const [editing, setEditing] = useState<ComplianceRow | "new" | null>(null);
  const [renewing, setRenewing] = useState<ComplianceRow | null>(null);

  const status = (c: ComplianceRow) =>
    c.daysLeft === null
      ? { label: t("sop.lc.noDate"), cls: "bg-secondary text-muted-foreground" }
      : c.overdue
        ? { label: t("sop.lc.expiredAgo", { days: -c.daysLeft }), cls: "bg-destructive/10 text-destructive" }
        : c.dueSoon
          ? { label: t("sop.lc.dueIn", { days: c.daysLeft }), cls: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" }
          : { label: t("sop.lc.validFor", { days: c.daysLeft }), cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200" };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button className="gap-1.5" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> {t("sop.lc.new")}</Button>
        <Button
          variant="outline"
          disabled={importCompliance.isPending}
          onClick={() => importCompliance.mutate(undefined, { onSuccess: (r) => toast.success(t("sop.lc.imported", { count: r.added })), onError: (e) => toast.error(errMsg(e)) })}
        >
          {t("sop.lc.addStarter")}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t("sop.lc.hint")}</p>
      {isLoading ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : !data?.length ? (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <FileBadge className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{t("sop.lc.empty")}</p>
        </Card>
      ) : (
        Object.entries(
          data.reduce<Record<string, ComplianceRow[]>>((acc, c) => ({ ...acc, [c.group || "Other"]: [...(acc[c.group || "Other"] ?? []), c] }), {}),
        ).map(([group, rows]) => (
        <section key={group} className="flex flex-col gap-1.5">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{group} · {rows.length}</h3>
        <Card className="flex flex-col divide-y divide-border p-0">
          {rows.map((c) => {
            const s = status(c);
            return (
              <div key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
                    {c.name}
                    <span className="text-xs font-normal text-muted-foreground">{t(`sop.lc.k.${c.kind}`)}{c.cycle && c.cycle !== "NONE" ? ` · ${CYCLES[c.cycle]?.toLowerCase()}` : ""}</span>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium sm:hidden", s.cls)}>{s.label}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[c.number && `#${c.number}`, c.expiresOn && `${t("sop.lc.expires")} ${d10(c.expiresOn)}`, c.provider, c.cost != null && formatCurrency(c.cost)].filter(Boolean).join(" · ") || "—"}
                  </p>
                  {c.history?.[0] && (
                    <p className="text-xs text-muted-foreground">
                      <T s={"Last done"} />{" "}{new Date(`${c.history[0].on}T00:00:00`).toLocaleDateString()} · {c.history[0].byName}{c.history[0].note ? ` · ${c.history[0].note}` : ""}
                    </p>
                  )}
                </div>
                <span className={cn("hidden rounded-full px-2.5 py-1 text-xs font-medium sm:inline", s.cls)}>{s.label}</span>
                <div className="flex gap-1">
                  {c.providerPhone && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`${t("sop.lc.call")} ${c.provider ?? c.name}`} nativeButton={false} render={<a href={`tel:${c.providerPhone}`} />}><Phone className="h-4 w-4" /></Button>
                  )}
                  <Button variant="outline" size="sm" className="gap-1" onClick={() => setRenewing(c)}><RefreshCw className="h-3.5 w-3.5" /> {t("sop.lc.renew")}</Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`${t("sop.edit")} ${c.name}`} onClick={() => setEditing(c)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={`${t("sop.ed.remove")} ${c.name}`} onClick={() => confirm(t("sop.lc.deleteConfirm", { name: c.name })) && deleteCompliance.mutate(c.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            );
          })}
        </Card>
        </section>
        ))
      )}
      {editing && <ComplianceDialog item={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {renewing && <RenewDialog item={renewing} onClose={() => setRenewing(null)} />}
    </div>
  );
}
