"use client";

import { T, tr } from "@/lib/i18n/context";

import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Bi, EmptyState, KitchenHeader, QuickGrid, QuickTab, ScrollAids, Thumbs, useBi } from "@/components/kitchen/kit";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { PlaybookEditor } from "@/components/sop/playbooks-tab";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useKitchenCan } from "@/hooks/use-kitchen-access";
import { useBranch } from "@/hooks/use-branch";
import { usePlaybooks, useSopActions, type PlaybookRow } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";
import { BRAND, CHANNEL_META, TONE_CYCLE } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

const TIER = {
  BEST: { mark: "✓", label: "Best fit", cls: "border-[#3D8B49] bg-[#E7F3E8] dark:bg-[#17301b]", dot: "bg-[#3D8B49]" },
  LIMITED: { mark: "!", label: "Limited fit (max 2 boxes)", cls: "border-[#C4922B] bg-[#FBF0DC] dark:bg-[#3a2e14]", dot: "bg-[#C4922B]" },
  NO: { mark: "✕", label: "Do not book", cls: "border-[#C9524F] bg-[#FBEAE3] dark:bg-[#3a1d18]", dot: "bg-[#C9524F]" },
} as const;

function VehicleChart({ vehicles }: { vehicles: NonNullable<PlaybookRow["vehicles"]> }) {
  if (!vehicles.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[15px] font-bold"><Bi t={{ en: "Vehicle fitment chart", hi: "वाहन फिटमेंट चार्ट", gu: "વાહન ફિટમેન્ટ ચાર્ટ", mr: "वाहन फिटमेंट चार्ट" }} subClassName="text-xs" /></h2>
      {(["BEST", "LIMITED", "NO"] as const).map((tier) =>
        vehicles.filter((v) => v.tier === tier).map((v, i) => (
          <div key={`${tier}${i}`} className={cn("flex items-center gap-3 rounded-xl border-[1.5px] px-3 py-2.5", TIER[tier].cls)}>
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white", TIER[tier].dot)}>{TIER[tier].mark}</span>
            <span className="min-w-0">
              <Bi t={v.name} className="block text-[13px] font-bold" subClassName="text-[11px]" />
              {v.capacity && <Bi t={v.capacity} className="mt-0.5 block text-[11.5px] text-muted-foreground" subClassName="text-[11px]" />}
            </span>
          </div>
        )),
      )}
    </section>
  );
}

function Delivery() {
  const router = useRouter();
  const params = useSearchParams();
  const can = useKitchenCan();
  const manager = can("delivery.add");
  const { branchId } = useBranch();
  const { data: playbooks, isLoading } = usePlaybooks();
  const { importPlaybooks, deletePlaybook } = useSopActions(branchId);
  const { main } = useBi();
  const [editing, setEditing] = useState<PlaybookRow | "new" | null>(null);
  const list = playbooks ?? [];
  const current = list.find((p) => p.id === params.get("p")) ?? list[0];
  const sIdx = params.get("s");
  const section = current && sIdx !== null ? current.sections[Number(sIdx)] : undefined;
  const go = (q: string) => router.replace(`/sop/delivery${q}`, { scroll: false });

  if (section && current) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-10">
        <KitchenHeader back={{ href: `/sop/delivery?p=${current.id}`, label: `Back to ${CHANNEL_META[current.channel]?.label ?? "Delivery"}` }} eyebrow={main(current.title)} title={section.heading} icon="delivery" />
        <ol className="rounded-xl border border-border bg-card px-3.5">
          {section.items.map((it, i) => (
            <li key={i} className="flex gap-3 border-b border-border py-2.5 last:border-0">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-secondary font-mono text-[11px] font-bold text-[#AD4670]">{i + 1}</span>
              <Bi t={it} rich className="text-[13.5px] leading-relaxed" />
            </li>
          ))}
        </ol>
        <Thumbs photos={section.photos ?? []} />
        <ScrollAids backHref={`/sop/delivery?p=${current.id}`} backLabel="Back" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        back={{ href: "/sop", label: "Back to Kitchen" }}
        eyebrow="Kitchen"
        title={{ en: "Delivery & Online", hi: "डिलीवरी और ऑनलाइन", gu: "ડિલિવરી અને ઓનલાઇન", mr: "वितरण आणि ऑनलाइन" }}
        sub={{ en: "Pick a channel, then a topic", hi: "चैनल चुनें, फिर टॉपिक", gu: "એક ચેનલ પસંદ કરો, પછી એક વિષય", mr: "एक चॅनेल निवडा, नंतर एक विषय" }}
        icon="delivery"
        actions={manager ? <><Button size="sm" className={cn("gap-1.5", BRAND)} onClick={() => setEditing("new")}><Plus className="h-4 w-4" />{" "}<T s={"New playbook"} /></Button>{can("tools.import") && <ExcelButton scope="delivery" />}</> : undefined}
      />
      {isLoading ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : list.length === 0 ? (
        <EmptyState title={tr("No delivery playbooks yet")} sub={manager ? "Add the starter playbooks: your delivery standard with a vehicle chart, Zomato and Swiggy." : undefined}>
          {manager && (
            <Button className={cn("gap-1.5", BRAND)} disabled={importPlaybooks.isPending} onClick={() => importPlaybooks.mutate(undefined, { onSuccess: (r) => toast.success(`Added ${r.added} playbooks`), onError: (e) => toast.error(errMsg(e)) })}>
              <Sparkles className="h-4 w-4" />{" "}<T s={"Add starter playbooks"} />
            </Button>
          )}
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {list.map((p) => (
              <button key={p.id} type="button" onClick={() => go(`?p=${p.id}`)} aria-pressed={current?.id === p.id}
                className={cn("rounded-xl px-1.5 py-3 text-[11px] font-extrabold leading-tight tracking-wide transition-opacity", CHANNEL_META[p.channel]?.className, current?.id === p.id ? "opacity-100 shadow-md" : "opacity-50")}>
                {CHANNEL_META[p.channel]?.label.toUpperCase() ?? p.channel}
              </button>
            ))}
          </div>
          {current && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold"><Bi t={current.title} subClassName="text-xs" /></h2>
                {(can("delivery.edit") || can("delivery.delete")) && (
                  <div className="flex gap-2">
                    {can("delivery.edit") && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setEditing(current)}><Pencil className="h-4 w-4" />{" "}<T s={"Edit"} /></Button>}
                    {can("delivery.delete") && <Button size="sm" variant="outline" className="border-[#C9524F] text-[#C9524F]" aria-label={tr("Delete playbook")} onClick={() => confirm(`Delete "${main(current.title)}"?`) && deletePlaybook.mutate(current.id, { onSuccess: () => go("") })}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                )}
              </div>
              <QuickGrid>
                {current.sections.map((s, i) => (
                  <QuickTab key={i} onClick={() => go(`?p=${current.id}&s=${i}`)} title={s.heading} toneKey={i === 0 && current.channel === "HOUSE" ? "maroon" : TONE_CYCLE[i % TONE_CYCLE.length]} featured={i === 0 && current.channel === "HOUSE"} meta={`${s.items.length} steps`} />
                ))}
              </QuickGrid>
              <VehicleChart vehicles={current.vehicles ?? []} />
            </div>
          )}
        </>
      )}
      {editing && <PlaybookEditor playbook={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export default function DeliveryPage() {
  return (
    <Suspense>
      <Delivery />
    </Suspense>
  );
}
