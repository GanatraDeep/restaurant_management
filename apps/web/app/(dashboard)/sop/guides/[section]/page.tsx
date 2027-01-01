"use client";

import { T, dual, tr } from "@/lib/i18n/context";

import { MessageCircle, Pencil, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { KitchenGuideDto, LText } from "@nodedr-restaurant/types";
import { GuideEditor } from "@/components/kitchen/guide-editor";
import { Bi, EmptyState, KitchenHeader, QuickGrid, QuickTab, ScrollAids, Thumbs, useBi } from "@/components/kitchen/kit";
import { ExcelButton, type ExcelScope } from "@/components/kitchen/excel-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useKitchenCan } from "@/hooks/use-kitchen-access";
import { useBranch } from "@/hooks/use-branch";
import { useGuides, useKitchenActions, useKitchenLogs, type GuideRow } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { BRAND, GUIDE_SECTION_META } from "@/lib/kitchen";
import { whatsappUrl } from "@/lib/sop";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");
const SECTIONS = ["cleaning", "storage", "hygiene", "party"] as const;

function FrequencyBadge({ t }: { t: Partial<LText> | null }) {
  const { main } = useBi();
  if (!t || !main(t)) return null;
  return (
    <span className="inline-flex flex-col rounded-xl bg-[#FBF0DC] px-3.5 py-2 text-xs font-bold text-[#6b4a0e] dark:bg-[#3a2e14] dark:text-[#f2cd7a]">
      <Bi t={t} subClassName="!text-current opacity-80" />
    </span>
  );
}

/** yyyy-mm-dd in the device's time zone (for date inputs). */
const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Oil change log: date + note, last entries with who logged them. */
function OilLog() {
  const { branchId } = useBranch();
  const can = useKitchenCan();
  const manager = can("logs.delete");
  const { data: logs } = useKitchenLogs(branchId, "OIL", 120);
  const { addLog, deleteLog } = useKitchenActions(branchId);
  const [note, setNote] = useState("");
  const today = localDate(new Date());
  const [date, setDate] = useState(today);
  const last = logs?.[0];
  // Read once when the page opens; good enough for "N days ago".
  const [now] = useState(() => Date.now());
  const days = last ? Math.max(0, Math.floor((now - new Date(last.at).getTime()) / 86_400_000)) : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-[#8B6508] bg-[linear-gradient(122deg,#F8D25A_0%,#EAAE1F_40%,#F2C043_100%)] p-4 text-[#3A1F05]">
        <p className="text-xs font-bold uppercase tracking-wide"><T s={"Last oil change"} /></p>
        <p className="text-2xl font-extrabold">{last ? (days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} ago`) : "Not logged yet"}</p>
        {last && <p className="text-xs">{new Date(last.at).toLocaleString()} · {last.byName}{last.note ? ` · ${last.note}` : ""}</p>}
      </div>
      {can("logs.add") && (
      <form
        className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          // A past day keeps the time of logging; today is simply now.
          const at = date && date !== today ? new Date(`${date}T${new Date().toTimeString().slice(0, 8)}`).toISOString() : undefined;
          addLog.mutate({ kind: "OIL", at, note: note.trim() || undefined }, { onSuccess: () => { setNote(""); setDate(today); toast.success(tr("Oil change logged")); }, onError: (e2) => toast.error(errMsg(e2)) });
        }}
      >
        <label className="flex shrink-0 flex-col gap-0.5 text-xs text-muted-foreground">
          <span>{dual("Date of change", "तारीख", " / ")}</span>
          <Input type="date" className="h-9 w-auto" aria-label={tr("Date of oil change")} value={date} max={today} min={localDate(new Date(now - 31 * 86_400_000))} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <Input className="self-end" placeholder={dual("Note, e.g. Fryer 1, 15 L", "नोट", " / ")} aria-label={tr("Oil change note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        <Button type="submit" className={cn("shrink-0 gap-1.5 self-end", BRAND)} disabled={addLog.isPending}><Plus className="h-4 w-4" /> {date === today ? "Oil changed today" : "Log oil change"}</Button>
      </form>
      )}
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
        {(logs ?? []).slice(0, 10).map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <span><b className="font-semibold">{new Date(l.at).toLocaleDateString()}</b> <span className="text-muted-foreground">{new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {l.byName}</span>{l.note && <span className="block text-xs text-muted-foreground">{l.note}</span>}</span>
            {manager && <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={tr("Delete entry")} onClick={() => confirm(tr("Delete this entry?")) && deleteLog.mutate(l.id)}><Trash2 className="h-4 w-4" /></Button>}
          </li>
        ))}
        {logs?.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted-foreground"><T s={"No entries yet."} /></li>}
      </ul>
    </div>
  );
}

/** Party / event list: tick, set quantities, send the packing list on WhatsApp. */
function PartyList({ g }: { g: GuideRow }) {
  const { main } = useBi();
  const key = `rasoios-party:${g.id}`;
  const [event, setEvent] = useState("");
  const [state, setState] = useState<Record<string, { off?: boolean; qty?: string }>>({});
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState(saved.items ?? {});
      setEvent(saved.event ?? "");
    } catch {
      /* fresh list */
    }
  }, [key]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ items: state, event }));
    } catch {
      /* private mode */
    }
  }, [key, state, event]);
  const id = (gi: number, ii: number) => `${gi}:${ii}`;
  const send = () => {
    const lines: string[] = [`*${main(g.title)}*${event ? ` — ${event}` : ""}`];
    g.groups.forEach((grp, gi) => {
      const items = grp.items.flatMap((it, ii) => {
        const s = state[id(gi, ii)];
        return s?.off ? [] : [`• ${main(it)}${s?.qty ? ` × ${s.qty}` : ""}`];
      });
      if (items.length) lines.push("", `*${main(grp.name)}*`, ...items);
    });
    window.open(whatsappUrl(lines.join("\n")), "_blank", "noopener");
  };
  const total = g.groups.reduce((n, grp) => n + grp.items.length, 0);
  const off = Object.values(state).filter((s) => s.off).length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
        <Input placeholder={tr("Event / client name and date")} aria-label={tr("Event")} value={event} onChange={(e) => setEvent(e.target.value)} />
        <button type="button" className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-4 text-sm font-semibold text-white hover:bg-[#1ebe5a]" onClick={send}><MessageCircle className="h-4 w-4" />{" "}<T s={"Send on WhatsApp ("} />{total - off})</button>
        <Button variant="ghost" className="shrink-0 gap-1.5" onClick={() => confirm(tr("Start a fresh list?")) && setState({})}><RotateCcw className="h-4 w-4" />{" "}<T s={"Reset"} /></Button>
      </div>
      {g.groups.map((grp, gi) => (
        <section key={gi} className="rounded-xl border border-border bg-card px-3.5 py-2">
          <h3 className="py-1.5 text-sm font-bold"><Bi t={grp.name} subClassName="text-xs" /></h3>
          <ul>
            {grp.items.map((it, ii) => {
              const s = state[id(gi, ii)] ?? {};
              const checked = !s.off;
              return (
                <li key={ii} className="flex items-center gap-3 border-t border-border py-2">
                  <button type="button" role="checkbox" aria-checked={checked} aria-label={main(it)} onClick={() => setState((x) => ({ ...x, [id(gi, ii)]: { ...s, off: checked } }))}
                    className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-extrabold text-white", checked ? "border-[#3D8B49] bg-[#3D8B49]" : "border-border")}>
                    {checked && "✓"}
                  </button>
                  <Bi t={it} className={cn("flex-1 text-[13px] font-semibold", !checked && "text-muted-foreground line-through")} subClassName="text-[11px]" />
                  <select aria-label={`Quantity of ${main(it)}`} className="h-8 w-14 rounded-md border border-border bg-secondary text-center font-mono text-xs" value={s.qty ?? ""} onChange={(e) => setState((x) => ({ ...x, [id(gi, ii)]: { ...s, qty: e.target.value } }))}>
                    <option value="">–</option>
                    {Array.from({ length: 30 }, (_, i) => String(i + 1)).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {(g.doList.length > 0 || g.dontList.length > 0) && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#3D8B49] bg-[#E7F3E8] p-3.5 text-[13px] text-[#1E4620] dark:bg-[#17301b] dark:text-[#bfe6c5]">
            <p className="mb-2 font-bold">{dual("✓ DO", "करें", " — ")}</p>
            <ul className="flex list-disc flex-col gap-2 pl-4">{g.doList.map((d, i) => <li key={i}><Bi t={d} subClassName="!text-current opacity-80" /></li>)}</ul>
          </div>
          <div className="rounded-xl border border-[#C9524F] bg-[#FBEAE3] p-3.5 text-[13px] text-[#7A2610] dark:bg-[#3a1d18] dark:text-[#f2c1bf]">
            <p className="mb-2 font-bold">{dual("✕ DON'T", "न करें", " — ")}</p>
            <ul className="flex list-disc flex-col gap-2 pl-4">{g.dontList.map((d, i) => <li key={i}><Bi t={d} subClassName="!text-current opacity-80" /></li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}

function GuideBody({ g }: { g: GuideRow }) {
  const isJain = g.color === "veg";
  if (g.kind === "LOG") return <OilLog />;
  if (g.kind === "CHECKLIST") return <PartyList g={g} />;
  return (
    <div className="flex flex-col gap-4">
      {g.kind === "TABLE" && g.target && <FrequencyBadge t={g.target} />}
      {g.points.length > 0 &&
        (g.kind === "STEPS" ? (
          <ol className="rounded-xl border border-border bg-card px-3.5">
            {g.points.map((p, i) => (
              <li key={i} className="flex gap-3 border-b border-border py-2.5 last:border-0">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-secondary font-mono text-[11px] font-bold text-[#AD4670]">{i + 1}</span>
                <Bi t={p} rich className="text-[13.5px] leading-relaxed" />
              </li>
            ))}
          </ol>
        ) : (
          <ul className={cn("flex list-disc flex-col gap-2.5 rounded-xl border p-4 pl-8 text-[13px] leading-relaxed", isJain ? "border-2 border-[#3D8B49] bg-[#E7F3E8] text-[#1E4620] dark:bg-[#17301b] dark:text-[#bfe6c5]" : "border-border bg-card")}>
            {g.points.map((p, i) => <li key={i}><Bi t={p} rich subClassName={isJain ? "!text-current opacity-80" : undefined} /></li>)}
          </ul>
        ))}
      {g.groups.map((grp, i) => (
        <section key={i} className={cn("rounded-xl border p-4", isJain ? "border-[#3D8B49] bg-[#E7F3E8] text-[#1E4620] dark:bg-[#17301b] dark:text-[#bfe6c5]" : "border-border bg-card")}>
          <h3 className="mb-2 text-sm font-extrabold"><Bi t={grp.name} subClassName={isJain ? "!text-current opacity-80" : undefined} /></h3>
          <ul className="flex list-disc flex-col gap-2.5 pl-5 text-[13px] leading-relaxed">
            {grp.items.map((it, j) => <li key={j}><Bi t={it} rich subClassName={isJain ? "!text-current opacity-80" : undefined} /></li>)}
          </ul>
        </section>
      ))}
      {g.kind === "TABLE" && (
        <ul className="rounded-xl border border-border bg-card px-3.5">
          {g.rows.map((r, i) => (
            <li key={i} className="flex justify-between gap-3 border-b border-border py-2.5 text-[13px] last:border-0">
              <Bi t={r.item} className="font-bold" subClassName="text-xs" />
              {r.notes && <Bi t={r.notes} className="max-w-[55%] text-right text-muted-foreground" subClassName="text-xs" />}
            </li>
          ))}
        </ul>
      )}
      <Thumbs photos={g.photos} />
    </div>
  );
}

function GuidesSection({ section }: { section: string }) {
  const S = section.toUpperCase() as KitchenGuideDto["section"];
  const meta = GUIDE_SECTION_META[S];
  const params = useSearchParams();
  const gid = params.get("g");
  const can = useKitchenCan();
  const sec = section.toLowerCase();
  const manager = can(`${sec}.add`);
  const { branchId } = useBranch();
  const { data: guides, isLoading } = useGuides(S);
  const { importGuides, deleteGuide } = useKitchenActions(branchId);
  const { main } = useBi();
  const [editing, setEditing] = useState<GuideRow | "new" | null>(null);
  // The oil change tile says how long ago the oil was last changed.
  const hasLog = (guides ?? []).some((x) => x.kind === "LOG");
  const { data: oil } = useKitchenLogs(hasLog ? branchId : null, "OIL", 120);
  const [openedAt] = useState(() => Date.now());
  const oilAgo = oil?.[0] ? Math.max(0, Math.floor((openedAt - new Date(oil[0].at).getTime()) / 86_400_000)) : null;
  const list = useMemo(() => [...(guides ?? [])].sort((a, b) => Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder), [guides]);
  // A section with one page (the party list) opens it straight away.
  const g = list.find((x) => x.id === gid) ?? (list.length === 1 && S === "PARTY" ? list[0] : undefined);

  if (!meta) return <EmptyState title={tr("Unknown section")} />;
  const sectionTitle = main(meta.title);

  if (g) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-10">
        <KitchenHeader
          back={S === "PARTY" && list.length === 1 ? { href: "/sop", label: "Back to Kitchen" } : { href: `/sop/guides/${section}`, label: `Back to ${sectionTitle}` }}
          eyebrow={sectionTitle}
          title={g.title}
          icon={section}
          actions={can(`${sec}.edit`) || can(`${sec}.delete`) ? (
            <>
              {can(`${sec}.edit`) && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setEditing(g)}><Pencil className="h-4 w-4" />{" "}<T s={"Edit"} /></Button>}
              {can("tools.import") && <ExcelButton scope={section as ExcelScope} />}
              {can(`${sec}.delete`) && <Button size="sm" variant="outline" className="gap-1.5 border-[#C9524F] text-[#C9524F]" onClick={() => confirm(`Delete "${main(g.title)}"?`) && deleteGuide.mutate(g.id, { onError: (e) => toast.error(errMsg(e)) })}><Trash2 className="h-4 w-4" /></Button>}
            </>
          ) : undefined}
        />
        {g.kind !== "TABLE" && <FrequencyBadge t={g.frequency} />}
        <GuideBody g={g} />
        {g.updatedByName && <p className="text-xs text-muted-foreground"><T s={"Last changed by"} />{" "}{g.updatedByName} · {new Date(g.updatedAt).toLocaleDateString()}</p>}
        <ScrollAids backHref={`/sop/guides/${section}`} backLabel={`Back to ${sectionTitle}`} />
        {editing && <GuideEditor section={S} guide={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        back={{ href: "/sop", label: "Back to Kitchen" }}
        eyebrow="Kitchen"
        title={meta.title}
        sub={meta.sub}
        icon={section}
        actions={manager ? <><Button size="sm" className={cn("gap-1.5", BRAND)} onClick={() => setEditing("new")}><Plus className="h-4 w-4" />{" "}<T s={"New page"} /></Button>{can("tools.import") && <ExcelButton scope={section as ExcelScope} />}</> : undefined}
      />
      {isLoading ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : list.length === 0 ? (
        <EmptyState title={tr("Nothing here yet")} sub={manager ? `Add the starter pages (${main(meta.starterHint)}) and change them to match your kitchen.` : "Your manager hasn't added these pages yet."}>
          {manager && (
            <Button className={cn("gap-1.5", BRAND)} disabled={importGuides.isPending}
              onClick={() => importGuides.mutate(S, { onSuccess: (r) => toast.success(`Added ${r.added} pages`), onError: (e) => toast.error(errMsg(e)) })}>
              <Sparkles className="h-4 w-4" />{" "}<T s={"Add starter pages"} />
            </Button>
          )}
        </EmptyState>
      ) : (
        <QuickGrid>
          {list.map((x) => (
            <QuickTab key={x.id} href={`/sop/guides/${section}?g=${x.id}`} title={x.title} toneKey={x.color ?? meta.tone} featured={x.featured}
              meta={
                x.kind === "LOG" && oil
                  ? oilAgo === null
                    ? "Not logged yet"
                    : `Last changed ${oilAgo === 0 ? "today" : `${oilAgo} day${oilAgo === 1 ? "" : "s"} ago`}`
                  : x.frequency ? main(x.frequency) : x.kind === "TABLE" ? `${x.rows.length} items` : x.kind === "STEPS" ? `${x.points.length} steps` : undefined
              } />
          ))}
        </QuickGrid>
      )}
      {editing && <GuideEditor section={S} guide={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export default function GuidesPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = use(params);
  if (!(SECTIONS as readonly string[]).includes(section)) return <EmptyState title={tr("Unknown section")} />;
  return (
    <Suspense>
      <GuidesSection section={section} />
    </Suspense>
  );
}

