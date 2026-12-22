"use client";

import {
  CalendarClock,
  Check,
  Gift,
  Layers,
  Pencil,
  Percent,
  Plus,
  Search,
  Store,
  Tag,
  Ticket,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCustomers } from "@/hooks/use-customers";
import {
  useDiscountRuleActions,
  useDiscountRuleOptions,
  useDiscountRules,
  type DiscountRule,
  type DiscountRuleOptions,
} from "@/hooks/use-discount-rules";
import { ApiError } from "@/lib/api";
import {
  AUDIENCE_LABELS,
  DAY_SHORT,
  PRESETS,
  SOURCE_LABELS,
  draftToDto,
  emptyDraft,
  isExpired,
  offerHeadline,
  scopeText,
  whenText,
  type RuleDraft,
} from "@/lib/discount-rules";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

// --- small building blocks ---------------------------------------------------

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg bg-secondary p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
            value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors",
        on ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground hover:bg-secondary",
      )}
    >
      {on && <Check className="h-3 w-3" />}
      {children}
    </button>
  );
}

function Section({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-muted-foreground">{icon}</span>
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-3 pl-6">{children}</div>
    </section>
  );
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
const num = (v: string) => (v === "" ? null : Number(v));
const dateInput = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "");
const fromDateInput = (v: string, endOfDay: boolean) =>
  v ? new Date(`${v}T${endOfDay ? "23:59:00" : "00:00:00"}`).toISOString() : null;

/** Searchable multi-select of menu items, grouped by category. */
function ItemPicker({
  options,
  selected,
  onChange,
}: {
  options: DiscountRuleOptions;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const catName = new Map(options.categories.map((c) => [c.id, c.name]));
  const shown = options.items.filter((i) => i.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search dishes" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
        {shown.map((i) => (
          <Chip key={i.id} on={selected.includes(i.id)} onClick={() => onChange(toggle(selected, i.id))}>
            {i.name}
            <span className="text-[10px] text-muted-foreground">· {catName.get(i.categoryId)}</span>
          </Chip>
        ))}
        {!shown.length && <p className="text-xs text-muted-foreground">No dishes match.</p>}
      </div>
    </div>
  );
}

function CustomerPicker({
  branchId,
  known,
  selected,
  onChange,
}: {
  branchId: string | null;
  known: DiscountRuleOptions["customers"];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const { data } = useCustomers(branchId, search.trim().length >= 2 ? search.trim() : undefined);
  const [picked, setPicked] = useState(known.filter((c) => selected.includes(c.id)));
  const label = (c: { name: string | null; phone: string | null }) => c.name || c.phone || "Customer";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {picked.map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs">
            {label(c)}
            <button
              type="button"
              aria-label={`Remove ${label(c)}`}
              onClick={() => {
                setPicked(picked.filter((p) => p.id !== c.id));
                onChange(selected.filter((x) => x !== c.id));
              }}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <Input placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      {search.trim().length >= 2 && (
        <div className="flex max-h-36 flex-col overflow-y-auto rounded-lg border border-border">
          {(data ?? [])
            .filter((c) => !selected.includes(c.id))
            .slice(0, 8)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                className="flex justify-between px-3 py-2 text-left text-sm hover:bg-secondary"
                onClick={() => {
                  setPicked([...picked, { id: c.id, name: c.name, phone: c.phone }]);
                  onChange([...selected, c.id]);
                  setSearch("");
                }}
              >
                <span>{c.name || "—"}</span>
                <span className="text-xs text-muted-foreground">{c.phone}</span>
              </button>
            ))}
          {data && !data.length && <p className="px-3 py-2 text-xs text-muted-foreground">No customers found.</p>}
        </div>
      )}
    </div>
  );
}

// --- the form ---------------------------------------------------------------------

function RuleDialog({
  branchId,
  options,
  initial,
  ruleId,
  onClose,
}: {
  branchId: string | null;
  options: DiscountRuleOptions;
  initial: RuleDraft;
  ruleId: string | null;
  onClose: () => void;
}) {
  const [d, setD] = useState<RuleDraft>(initial);
  const set = (patch: Partial<RuleDraft>) => setD((prev) => ({ ...prev, ...patch }));
  const { save } = useDiscountRuleActions(branchId);
  const names = useMemo(
    () => new Map([...options.categories, ...options.items].map((x) => [x.id, x.name] as const)),
    [options],
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: ruleId, dto: draftToDto(d) },
      {
        onSuccess: () => {
          toast.success(ruleId ? "Offer updated" : "Offer created");
          onClose();
        },
        onError: (err) => {
          const issues = err instanceof ApiError && Array.isArray(err.issues) ? (err.issues as { message?: string }[]) : [];
          toast.error(issues.length ? issues.map((i) => i.message).filter(Boolean).join(" · ") : errMsg(err));
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{ruleId ? "Edit offer" : "New offer"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <Section icon={<Tag className="h-4 w-4" />} title="Offer">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-name">Name</Label>
                <Input id="dr-name" value={d.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} placeholder="e.g. Grand opening offer" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-desc">Note for staff (optional)</Label>
                <Input id="dr-desc" value={d.description} onChange={(e) => set({ description: e.target.value })} maxLength={200} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                value={d.trigger}
                onChange={(trigger) => set({ trigger })}
                options={[
                  { value: "AUTOMATIC", label: "Applies automatically" },
                  { value: "CODE", label: "Needs a code" },
                ]}
              />
              {d.trigger === "CODE" && (
                <Input
                  aria-label="Code"
                  className="w-40 font-mono uppercase"
                  value={d.code}
                  onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })}
                  placeholder="OPENING20"
                  maxLength={24}
                />
              )}
            </div>
          </Section>

          <Section icon={<Percent className="h-4 w-4" />} title="Discount">
            <Segmented
              value={d.kind}
              onChange={(kind) => set({ kind, value: kind === "BUY_X_GET_Y" ? 100 : d.kind === "BUY_X_GET_Y" ? 10 : d.value })}
              options={[
                { value: "PERCENT", label: "% off" },
                { value: "FLAT", label: "₹ off" },
                { value: "BUY_X_GET_Y", label: "Buy X get Y" },
              ]}
            />
            {d.kind === "BUY_X_GET_Y" ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="dr-buy">Buy</Label>
                  <Input id="dr-buy" type="number" min={1} value={d.buyQty ?? ""} onChange={(e) => set({ buyQty: num(e.target.value) })} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="dr-get">Get</Label>
                  <Input id="dr-get" type="number" min={1} value={d.getQty ?? ""} onChange={(e) => set({ getQty: num(e.target.value) })} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="dr-off">% off those</Label>
                  <Input id="dr-off" type="number" min={1} max={100} value={d.value} onChange={(e) => set({ value: Number(e.target.value) })} />
                </div>
                <p className="col-span-3 text-xs text-muted-foreground">
                  The cheapest qualifying items are the ones discounted. 100% = free.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:w-2/3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="dr-value">{d.kind === "PERCENT" ? "Percent off" : "Amount off (₹)"}</Label>
                  <Input id="dr-value" type="number" min={0} step="any" value={d.value} onChange={(e) => set({ value: Number(e.target.value) })} />
                </div>
                {d.kind === "PERCENT" && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="dr-max">Max discount (₹)</Label>
                    <Input id="dr-max" type="number" min={0} placeholder="No cap" value={d.maxDiscount ?? ""} onChange={(e) => set({ maxDiscount: num(e.target.value) })} />
                  </div>
                )}
              </div>
            )}
          </Section>

          <Section icon={<Layers className="h-4 w-4" />} title="Applies to" hint="Only these items are discounted; the rest of the bill is full price.">
            <Segmented
              value={d.scope}
              onChange={(scope) => set({ scope })}
              options={[
                { value: "BILL", label: "Whole bill" },
                { value: "CATEGORIES", label: "Categories" },
                { value: "ITEMS", label: "Specific dishes" },
              ]}
            />
            {d.scope === "CATEGORIES" && (
              <div className="flex flex-wrap gap-1.5">
                {options.categories.map((c) => (
                  <Chip key={c.id} on={d.categoryIds.includes(c.id)} onClick={() => set({ categoryIds: toggle(d.categoryIds, c.id) })}>
                    {c.name}
                  </Chip>
                ))}
              </div>
            )}
            {d.scope === "ITEMS" && <ItemPicker options={options} selected={d.menuItemIds} onChange={(menuItemIds) => set({ menuItemIds })} />}
            <details className="text-sm" open={d.excludeMenuItemIds.length > 0}>
              <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                Exclude dishes{d.excludeMenuItemIds.length ? ` (${d.excludeMenuItemIds.length})` : ""}
              </summary>
              <div className="mt-2">
                <ItemPicker options={options} selected={d.excludeMenuItemIds} onChange={(excludeMenuItemIds) => set({ excludeMenuItemIds })} />
              </div>
            </details>
            {d.scope !== "BILL" && (d.categoryIds.length > 0 || d.menuItemIds.length > 0) && (
              <p className="text-xs text-muted-foreground">On: {scopeText(d, names)}</p>
            )}
          </Section>

          <Section icon={<Users className="h-4 w-4" />} title="Who gets it">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(AUDIENCE_LABELS) as RuleDraft["audience"][]).map((a) => (
                <Chip key={a} on={d.audience === a} onClick={() => set({ audience: a })}>
                  {AUDIENCE_LABELS[a]}
                </Chip>
              ))}
            </div>
            {d.audience === "TIERS" &&
              (options.tiers.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {options.tiers.map((t) => (
                    <Chip key={t.id} on={d.tierIds.includes(t.id)} onClick={() => set({ tierIds: toggle(d.tierIds, t.id) })}>
                      {t.name}
                    </Chip>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No loyalty tiers yet. Add them under Loyalty.</p>
              ))}
            {d.audience === "CUSTOMERS" && (
              <CustomerPicker branchId={branchId} known={options.customers} selected={d.customerIds} onChange={(customerIds) => set({ customerIds })} />
            )}
            {d.audience !== "ALL" && (
              <p className="text-xs text-muted-foreground">The customer must be on the bill (added at the POS or signed in online).</p>
            )}
          </Section>

          <Section icon={<Store className="h-4 w-4" />} title="Which orders" hint="Leave all off for every order.">
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                <Chip key={k} on={d.orderSources.includes(k)} onClick={() => set({ orderSources: toggle(d.orderSources, k) })}>
                  {label}
                </Chip>
              ))}
            </div>
          </Section>

          <Section icon={<CalendarClock className="h-4 w-4" />} title="When">
            <div className="grid grid-cols-2 gap-3 sm:w-2/3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-from">Starts</Label>
                <Input id="dr-from" type="date" value={dateInput(d.validFrom)} onChange={(e) => set({ validFrom: fromDateInput(e.target.value, false) })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-until">Ends</Label>
                <Input id="dr-until" type="date" value={dateInput(d.validUntil)} onChange={(e) => set({ validUntil: fromDateInput(e.target.value, true) })} />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DAY_SHORT.map((label, i) => (
                <Chip
                  key={label}
                  on={d.daysOfWeek.includes(i)}
                  onClick={() => set({ daysOfWeek: d.daysOfWeek.includes(i) ? d.daysOfWeek.filter((x) => x !== i) : [...d.daysOfWeek, i] })}
                >
                  {label}
                </Chip>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:w-2/3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-start">From time</Label>
                <Input id="dr-start" type="time" value={d.startTime ?? ""} onChange={(e) => set({ startTime: e.target.value || null })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-end">To time</Label>
                <Input id="dr-end" type="time" value={d.endTime ?? ""} onChange={(e) => set({ endTime: e.target.value || null })} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{whenText(d)}. No days picked means every day.</p>
          </Section>

          <Section icon={<Ticket className="h-4 w-4" />} title="Limits">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-min">Min bill (₹)</Label>
                <Input id="dr-min" type="number" min={0} value={d.minOrderAmount || ""} placeholder="None" onChange={(e) => set({ minOrderAmount: Number(e.target.value) || 0 })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-limit">Total uses</Label>
                <Input id="dr-limit" type="number" min={1} value={d.usageLimit ?? ""} placeholder="Unlimited" onChange={(e) => set({ usageLimit: num(e.target.value) })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dr-per">Per customer</Label>
                <Input id="dr-per" type="number" min={1} value={d.perCustomerLimit ?? ""} placeholder="Unlimited" onChange={(e) => set({ perCustomerLimit: num(e.target.value) })} />
              </div>
            </div>
            <label className="flex items-center justify-between gap-4 text-sm">
              <span>
                Stack with other offers
                <span className="block text-xs text-muted-foreground">Off: only the biggest single discount applies. On: added on top of it.</span>
              </span>
              <Switch checked={d.stackable} onCheckedChange={(stackable) => set({ stackable })} />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm">
              <span>
                Show on the online store
                <span className="block text-xs text-muted-foreground">Listed in the store’s offers band.</span>
              </span>
              <Switch checked={d.showOnStore} onCheckedChange={(showOnStore) => set({ showOnStore })} />
            </label>
          </Section>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {ruleId ? "Save offer" : "Create offer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// --- list -------------------------------------------------------------------------

const draftOf = (r: DiscountRule): RuleDraft => ({
  ...emptyDraft(),
  ...r,
  description: r.description ?? "",
  code: r.code ?? "",
});

export function DiscountRules({ branchId }: { branchId: string | null }) {
  const { data: rules, isLoading } = useDiscountRules(branchId);
  const { data: options } = useDiscountRuleOptions(branchId);
  const { setActive, remove } = useDiscountRuleActions(branchId);
  const [editing, setEditing] = useState<{ id: string | null; draft: RuleDraft } | null>(null);
  const names = useMemo(
    () => new Map([...(options?.categories ?? []), ...(options?.items ?? [])].map((x) => [x.id, x.name] as const)),
    [options],
  );
  const tierName = new Map((options?.tiers ?? []).map((t) => [t.id, t.name]));

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Start from a ready-made offer</h2>
            <p className="text-xs text-muted-foreground">Pick one, then choose the dishes, customers and dates.</p>
          </div>
          <Button size="sm" onClick={() => setEditing({ id: null, draft: emptyDraft() })} disabled={!options}>
            <Plus className="h-4 w-4" /> Blank offer
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={!options}
              onClick={() => setEditing({ id: null, draft: { ...emptyDraft(), ...p.build() } })}
              className="flex flex-col items-start gap-0.5 rounded-lg border border-border p-3 text-left transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-50"
            >
              <span className="text-sm font-medium">{p.title}</span>
              <span className="text-xs text-muted-foreground">{p.hint}</span>
            </button>
          ))}
        </div>
      </Card>

      {isLoading ? (
        <Skeleton className="h-24" />
      ) : rules && rules.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {rules.map((r) => {
            const expired = isExpired(r);
            const live = r.isActive && !expired;
            const audience =
              r.audience === "TIERS"
                ? r.tierIds.map((t) => tierName.get(t) ?? "tier").join(", ")
                : r.audience === "CUSTOMERS"
                  ? `${r.customerIds.length} chosen customer${r.customerIds.length === 1 ? "" : "s"}`
                  : AUDIENCE_LABELS[r.audience];
            return (
              <Card key={r.id} className={cn("flex flex-col gap-3 p-4", !live && "opacity-70")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-semibold">{r.name}</h3>
                      {r.trigger === "CODE" && (
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">{r.code}</span>
                      )}
                      {r.stackable && <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">Stacks</span>}
                      {expired && <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">Ended</span>}
                    </div>
                    <p className="mt-0.5 text-lg font-bold text-primary">{offerHeadline(r)}</p>
                  </div>
                  <Switch
                    checked={r.isActive}
                    aria-label={r.isActive ? "Turn offer off" : "Turn offer on"}
                    onCheckedChange={(isActive) => setActive.mutate({ id: r.id, isActive }, { onError: (e) => toast.error(errMsg(e)) })}
                  />
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">On</dt>
                  <dd>{scopeText(r, names)}</dd>
                  <dt className="text-muted-foreground">For</dt>
                  <dd>
                    {audience}
                    {r.orderSources.length ? ` · ${r.orderSources.map((s) => SOURCE_LABELS[s] ?? s).join(", ")}` : ""}
                  </dd>
                  <dt className="text-muted-foreground">When</dt>
                  <dd>{whenText(r)}</dd>
                  {(r.minOrderAmount > 0 || r.perCustomerLimit) && (
                    <>
                      <dt className="text-muted-foreground">Rules</dt>
                      <dd>
                        {[
                          r.minOrderAmount > 0 && `Min bill ₹${r.minOrderAmount}`,
                          r.perCustomerLimit && `${r.perCustomerLimit}× per customer`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </dd>
                    </>
                  )}
                </dl>
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Gift className="h-3.5 w-3.5" />
                    Used {r.usedCount}
                    {r.usageLimit ? ` / ${r.usageLimit}` : ""} {r.usedCount === 1 && !r.usageLimit ? "time" : "times"}
                  </span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing({ id: r.id, draft: draftOf(r) })} disabled={!options}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => {
                        if (confirm(`Delete “${r.name}”?`))
                          remove.mutate(r.id, { onSuccess: () => toast.success("Offer deleted"), onError: (e) => toast.error(errMsg(e)) });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <Percent className="h-8 w-8 text-muted-foreground" strokeWidth={1.5} />
          <p className="font-medium">No offers yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Offers apply at the POS and on the online store: discount some categories or dishes, reward first orders or loyalty tiers, or run them only at certain times.
          </p>
        </Card>
      )}

      {editing && options && (
        <RuleDialog
          key={editing.id ?? "new"}
          branchId={branchId}
          options={options}
          initial={editing.draft}
          ruleId={editing.id}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
