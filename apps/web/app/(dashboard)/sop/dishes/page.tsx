"use client";

import { T, dual, tr } from "@/lib/i18n/context";

import { ChevronRight, Layers, Library, Link2, Plus, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Bi, EmptyState, KitchenHeader, QuickGrid, QuickTab, ScrollAids, useBi, VegMark } from "@/components/kitchen/kit";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { MenuLinkDialog } from "@/components/kitchen/menu-link-dialog";
import { SectionsDialog } from "@/components/kitchen/sections-dialog";
import { useStarterSetup } from "@/components/kitchen/setup";
import { LibraryDialog } from "@/components/sop/sops-tab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useKitchenCan } from "@/hooks/use-kitchen-access";
import { useBranch } from "@/hooks/use-branch";
import { useMenuLinks } from "@/hooks/use-menu-link";
import { useCostSettings, useSopCategories } from "@/hooks/use-kitchen";
import { useSops, type SopSummary } from "@/hooks/use-sop";
import { BRAND, tone } from "@/lib/kitchen";
import { variantLabel } from "@/lib/sop";
import { cn } from "@/lib/utils";

function DishRow({ s, target, onPos }: { s: SopSummary; target?: number; onPos?: string }) {
  const price = s.menuPrice != null ? Number(s.menuPrice) : null;
  const pct = price && s.cost?.total != null ? (s.cost.total / price) * 100 : null;
  return (
    <Link href={`/sop/${s.id}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5 transition-colors hover:bg-secondary/50">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.coverUrl ? <img src={s.coverUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <VegMark className="text-sm opacity-45" />}
      </span>
      <span className="min-w-0 flex-1">
        <Bi t={s.title} className="block text-sm font-semibold text-foreground" subClassName="text-xs" />
        <span className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
          {s.isPrep && <span className="rounded-full bg-[#F4E8D3] px-2 py-0.5 font-bold text-[#7a5410] dark:bg-[#3a2e14] dark:text-[#f2cd7a]"><T s={"PREP"} /></span>}
          {price != null && !s.isPrep && <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold">₹{price}</span>}
          {onPos && (
            <span title={`On the POS menu as “${onPos}”`} className="inline-flex items-center gap-1 rounded-full bg-[#E5EEF8] px-2 py-0.5 font-bold text-[#2c5d8f] dark:bg-[#16273a] dark:text-[#9cc3ea]">
              <Link2 className="h-3 w-3" />{" "}<T s={"POS"} />
            </span>
          )}
          {s.variants.map((v) => (
            <span key={v} className={cn("rounded-full px-2 py-0.5 font-semibold", v === "JAIN" ? tone("veg").tile + " " + tone("veg").text : "bg-secondary")}>
              {variantLabel(v).toUpperCase()}
            </span>
          ))}
          {s.stepCount ? <span>{s.stepCount} steps</span> : <span className="text-[#b9643f]"><T s={"steps not added yet"} /></span>}
          {pct != null && (
            <span className={cn("rounded-full px-2 py-0.5 font-semibold", target && pct > target ? "bg-[#FBEAE3] text-[#b23f3c] dark:bg-[#3a1d18] dark:text-[#f2a19e]" : "bg-[#E7F3E8] text-[#2f7139] dark:bg-[#17301b] dark:text-[#8fd49a]")}>
              <T s={"food cost"} />{" "}{pct.toFixed(1)}%
            </span>
          )}
        </span>
      </span>
      {!s.readCurrent && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C9524F]" aria-label={tr("Not read yet")} />}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function DishLibrary() {
  const params = useSearchParams();
  const catId = params.get("cat");
  const { data: me } = useCurrentUser();
  const can = useKitchenCan();
  const manager = can("dishes.add") || can("dishes.edit") || can("tools.import");
  const { data: sops, isLoading } = useSops();
  const { data: cats } = useSopCategories();
  const { data: costSettings } = useCostSettings(can("costing.view"));
  const { main } = useBi();
  const [q, setQ] = useState("");
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const starter = useStarterSetup();
  // Dishes ↔ POS menu items (needs the menu too).
  const menuLinker = can("tools.menulink") && hasPermission(me?.user, "menu.manage");
  const { branchId } = useBranch();
  const [linkOpen, setLinkOpen] = useState(false);
  const { data: links } = useMenuLinks(branchId, can("tools.menulink") && hasPermission(me?.user, "menu.view"));
  const posName = useMemo(() => new Map((links?.dishes ?? []).filter((d) => d.item).map((d) => [d.id, d.item!.name])), [links]);

  const cat = cats?.find((c) => c.id === catId);
  const uncategorised = (sops ?? []).filter((s) => !s.categoryId || !cats?.some((c) => c.id === s.categoryId));
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = sops ?? [];
    if (catId === "other") list = uncategorised;
    else if (catId) list = list.filter((s) => s.categoryId === catId);
    if (needle) list = list.filter((s) => Object.values(s.title).some((v) => v?.toLowerCase().includes(needle)));
    return list;
  }, [sops, catId, q, uncategorised]);

  const actions = manager ? (
    <>
      {can("dishes.add") && (
        <Link href={`/sop/new${catId && catId !== "other" ? `?cat=${catId}` : ""}`}>
          <Button size="sm" className={cn("gap-1.5", BRAND)}><Plus className="h-4 w-4" />{" "}<T s={"New dish"} /></Button>
        </Link>
      )}
      {can("dishes.edit") && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSectionsOpen(true)}><Layers className="h-4 w-4" />{" "}<T s={"Sections"} /></Button>}
      {can("tools.import") && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setLibraryOpen(true)}><Library className="h-4 w-4" />{" "}<T s={"Starter dishes"} /></Button>}
      {can("tools.import") && <ExcelButton scope="dishes" />}
      {menuLinker && (
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setLinkOpen(true)}><Link2 className="h-4 w-4" />{" "}<T s={"POS menu"} /></Button>
      )}
    </>
  ) : undefined;

  const inCategory = catId !== null;
  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        back={inCategory ? { href: "/sop/dishes", label: "Back to Dish Library" } : { href: "/sop", label: "Back to Kitchen" }}
        eyebrow={cat ? `${cat.code ?? ""} · ${main(cat.name)}` : "Dish Library"}
        title={cat ? cat.name : catId === "other" ? { en: "Other dishes", hi: "अन्य डिश", gu: "અન્ય વાનગીઓ", mr: "इतर पदार्थ" } : { en: "Dish Library", hi: "डिश लाइब्रेरी", gu: "ડીશ લાઇબ્રેરી", mr: "डिश लायब्ररी" }}
        sub={inCategory ? undefined : { en: "Pick a section, then a dish", hi: "सेक्शन चुनें, फिर डिश", gu: "એક વિભાગ પસંદ કરો, પછી એક વાનગી", mr: "एक विभाग निवडा, नंतर एक डिश" }}
        actions={actions}
        icon="dishes"
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-10 rounded-full pl-10" placeholder={dual("Search dishes", "डिश खोजें", " / ")} aria-label={tr("Search dishes")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {isLoading ? (
        <Skeleton className="h-60 rounded-xl" />
      ) : !inCategory && !q ? (
        sops?.length === 0 && !cats?.length ? (
          <EmptyState icon="dishes" title={tr("No dishes yet")} sub={manager ? "Add the starter library, fill the Excel template with your dishes, or write your first dish." : "Your manager hasn't added any dishes yet."}>
            {can("tools.import") && (
              <>
                <Button className={cn("gap-1.5", BRAND)} disabled={starter.busy} onClick={() => void starter.run()}><Sparkles className="h-4 w-4" />{" "}<T s={"Add the starter library"} /></Button>
                <ExcelButton scope="dishes" label={tr("Import from Excel")} />
              </>
            )}
          </EmptyState>
        ) : (
          <QuickGrid wide>
            {(cats ?? []).map((c) => (
              <QuickTab
                key={c.id}
                href={`/sop/dishes?cat=${c.id}`}
                code={c.code}
                title={c.name}
                toneKey={c.color}
                meta={`${c.dishCount ?? 0} dish${c.dishCount === 1 ? "" : "es"}${c.staffVisible ? "" : " · managers only"}`}
              />
            ))}
            {uncategorised.length > 0 && (
              <QuickTab href="/sop/dishes?cat=other" code="—" title={{ en: "Other", hi: "अन्य", gu: "અન્ય", mr: "इतर" }} toneKey="sky" meta={`${uncategorised.length} dishes`} />
            )}
          </QuickGrid>
        )
      ) : shown.length === 0 ? (
        <EmptyState title={q ? `Nothing matches “${q}”` : "No dishes in this section yet"} />
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((s) => <DishRow key={s.id} s={s} target={costSettings?.foodCostTarget} onPos={posName.get(s.id)} />)}
        </div>
      )}

      <ScrollAids backHref={inCategory ? "/sop/dishes" : "/sop"} backLabel="Back" />
      {can("dishes.edit") && <SectionsDialog open={sectionsOpen} onClose={() => setSectionsOpen(false)} />}
      {can("tools.import") && libraryOpen && <LibraryDialog onClose={() => setLibraryOpen(false)} />}
      {menuLinker && <MenuLinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} />}
    </div>
  );
}

export default function DishLibraryPage() {
  return (
    <Suspense>
      <DishLibrary />
    </Suspense>
  );
}
