"use client";

import { T, dual, tr } from "@/lib/i18n/context";

import { AlertTriangle, FileUp, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { Bi, KitchenHeader, QuickGrid, QuickTab, useBi, VegMark } from "@/components/kitchen/kit";
import { ImportDialog, SetupCard } from "@/components/kitchen/setup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useKitchenCan } from "@/hooks/use-kitchen-access";
import { TranslateButton } from "@/components/kitchen/translate-dialog";
import { useBranch } from "@/hooks/use-branch";
import { useGuides, useSopCategories } from "@/hooks/use-kitchen";
import { useChecklistsToday, useCompliance, useSops } from "@/hooks/use-sop";
import { GUIDE_SECTION_META, KITCHEN_SECTIONS, type Tone } from "@/lib/kitchen";

/** The POS on the Kitchen home: the screens a shift opens most. */
const POS_TILES: { key: string; href: string; title: { en: string; hi: string; gu?: string; mr?: string }; sub: string; tone: Tone; permission: string }[] = [
  { key: "pos", href: "/pos", title: { en: "Billing (POS)", hi: "बिलिंग", gu: "બિલિંગ (POS)", mr: "बिलिंग (POS)" }, sub: "Dine-in, takeaway, delivery", tone: "maroon", permission: "orders.create" },
  { key: "orders", href: "/orders", title: { en: "Orders", hi: "ऑर्डर", gu: "ઓર્ડર", mr: "ऑर्डर" }, sub: "Open, paid, online", tone: "peach", permission: "orders.create" },
  { key: "tables", href: "/tables", title: { en: "Tables", hi: "टेबल", gu: "કોષ્ટકો", mr: "टेबल्स" }, sub: "Live floor", tone: "mint", permission: "tables.view" },
  { key: "kds", href: "/kds", title: { en: "Kitchen Display", hi: "किचन डिस्प्ले", gu: "કિચન ડિસ્પ્લે", mr: "किचन डिस्प्ले" }, sub: "KOTs by station", tone: "ice", permission: "kds.manage" },
  { key: "menu", href: "/menu", title: { en: "Menu & Add-ons", hi: "मेनू और ऐड-ऑन", gu: "મેનુ અને એડ-ઓન્સ", mr: "मेनू आणि ॲड-ऑन" }, sub: "Items, prices, add-ons", tone: "maroon", permission: "menu.view" },
  { key: "riders", href: "/delivery", title: { en: "Home Delivery", hi: "होम डिलीवरी", gu: "હોમ ડિલિવરી", mr: "होम डिलिव्हरी" }, sub: "Riders and zones", tone: "peach", permission: "delivery.manage" },
];

/** Old ?tab= links (notifications, bookmarks) → the new section pages. */
const LEGACY_TABS: Record<string, string> = {
  sops: "/sop/dishes",
  checklists: "/sop/checklists",
  playbooks: "/sop/delivery",
  licences: "/sop/amc",
  training: "/sop/training",
  overview: "/sop/training?tab=overview",
};

function KitchenHome() {
  const router = useRouter();
  const params = useSearchParams();
  const legacy = params.get("tab");
  useEffect(() => {
    if (legacy && LEGACY_TABS[legacy]) router.replace(LEGACY_TABS[legacy]);
  }, [legacy, router]);

  const { data: me } = useCurrentUser();
  const can = useKitchenCan();
  const manager = can("tools.import");
  const { branchId } = useBranch();
  const { data: sops } = useSops();
  const { data: cats } = useSopCategories();
  const { data: guides } = useGuides();
  const { data: today } = useChecklistsToday(branchId);
  const { data: compliance } = useCompliance(branchId, can("amc.view"));
  const { main } = useBi();
  // The top-bar search lands here as ?q=…
  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [seenQ, setSeenQ] = useState(urlQ);
  if (urlQ !== seenQ) {
    setSeenQ(urlQ);
    setQ(urlQ);
  }
  const [importOpen, setImportOpen] = useState(false);

  const unread = sops?.filter((s) => !s.readCurrent).length ?? 0;
  const lists = today?.checklists ?? [];
  const overdueLists = lists.filter((c) => c.overdue).length;
  const amcAlerts = compliance?.filter((c) => c.overdue || c.dueSoon).length ?? 0;
  const amcOverdue = compliance?.filter((c) => c.overdue).length ?? 0;
  const guideCount = (section: string) => guides?.filter((g) => g.section === section).length ?? 0;

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (needle.length < 2) return null;
    const match = (t: Record<string, string | undefined>) => Object.values(t).some((v) => v?.toLowerCase().includes(needle));
    return {
      dishes: (sops ?? []).filter((s) => match(s.title)).slice(0, 12),
      pages: (guides ?? []).filter((g) => match(g.title as Record<string, string>)).slice(0, 8),
    };
  }, [q, sops, guides]);

  const meta: Record<string, React.ReactNode> = {
    dishes: sops ? `${sops.length} dishes · ${cats?.length ?? 0} sections${unread ? ` · ${unread} to read` : ""}` : null,
    cleaning: `${guideCount("CLEANING")} topics`,
    storage: `${guideCount("STORAGE")} tables`,
    hygiene: `${guideCount("HYGIENE")} checks`,
    party: guideCount("PARTY") ? "Ready to pack" : "Not set up",
    checklists: lists.length ? `${lists.filter((c) => c.completed).length}/${lists.length} done today` : "No checklists yet",
    amc: compliance ? `${compliance.length} items${amcAlerts ? ` · ${amcAlerts} due` : ""}` : null,
  };
  const badge = (key: string) => {
    const n = key === "dishes" ? unread : key === "checklists" ? overdueLists : key === "amc" ? amcAlerts : 0;
    return n ? <span className="rounded-full bg-[#C9524F] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{n}</span> : undefined;
  };

  const empty = manager && sops?.length === 0 && guides?.length === 0;
  const posTiles = POS_TILES.filter((t) => hasPermission(me?.user, t.permission));

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader
        eyebrow="Rasoi OS · Kitchen SOPs"
        title={{ en: "Kitchen", hi: "किचन", gu: "રસોડું", mr: "किचन" }}
        sub={{ en: "Recipes, hygiene, checklists and delivery — in your language", hi: "रेसिपी, हाइजीन, चेकलिस्ट और डिलीवरी — आपकी भाषा में", gu: "વાનગીઓ, સ્વચ્છતા, ચેકલિસ્ટ અને ડિલિવરી — તમારી ભાષામાં", mr: "पाककृती, स्वच्छता, चेकलिस्ट आणि वितरण — तुमच्या भाषेत" }}
        icon="home"
        actions={manager || can("tools.translate") ? (
          <>
            {can("tools.translate") && <TranslateButton />}
            {manager && <ExcelButton scope="all" label={tr("Excel — whole kitchen")} />}
            {manager && <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setImportOpen(true)}><FileUp className="h-4 w-4" />{" "}<T s={"Import"} /></Button>}
          </>
        ) : undefined}
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-11 rounded-full pl-10" placeholder={dual("Search dishes and pages…", "डिश खोजें…", " / ")} aria-label={tr("Search the kitchen")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {(amcOverdue > 0 || overdueLists > 0) && !results && (
        <div className="flex flex-col gap-1 rounded-xl border border-[#C9524F] bg-[#FBEAE3] p-3 text-sm text-[#7A2610] dark:bg-[#3a1d18] dark:text-[#f2a19e]">
          {amcOverdue > 0 && (
            <Link href="/sop/amc" className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> {amcOverdue}{" "}<T s={"AMC / licence item"} />{amcOverdue === 1 ? "" : "s"} overdue</Link>
          )}
          {overdueLists > 0 && (
            <Link href="/sop/checklists" className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> {overdueLists} checklist{overdueLists === 1 ? "" : "s"}{" "}<T s={"not done on time"} /></Link>
          )}
        </div>
      )}

      {results ? (
        <div className="flex flex-col gap-2">
          {results.dishes.length === 0 && results.pages.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground"><T s={"Nothing matches “"} />{q}”.</p>}
          {results.dishes.map((s) => (
            <Link key={s.id} href={`/sop/${s.id}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5 hover:bg-secondary/50">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.coverUrl ? <img src={s.coverUrl} alt="" className="h-full w-full object-cover" /> : <VegMark className="text-sm opacity-50" />}
              </span>
              <Bi t={s.title} className="text-sm font-semibold" />
            </Link>
          ))}
          {results.pages.map((g) => (
            <Link key={g.id} href={`/sop/guides/${g.section.toLowerCase()}?g=${g.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 hover:bg-secondary/50">
              <Bi t={g.title} className="text-sm font-semibold" />
              <span className="text-xs text-muted-foreground">{main(GUIDE_SECTION_META[g.section]?.title)}</span>
            </Link>
          ))}
        </div>
      ) : (
        <>
          {empty && <SetupCard onImport={() => setImportOpen(true)} />}
          {posTiles.length > 0 && (
            <section aria-label={tr("POS")} className="flex flex-col gap-2">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{dual("POS", "बिलिंग", " · ")}</p>
              <QuickGrid wide>
                {posTiles.map((t) => (
                  <QuickTab key={t.key} href={t.href} title={t.title} meta={t.sub} toneKey={t.tone} icon={t.key} />
                ))}
              </QuickGrid>
              <p className="mt-2 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{dual("Kitchen", "किचन", " · ")}</p>
            </section>
          )}
          <QuickGrid wide>
            {KITCHEN_SECTIONS.filter((s) => (s.ownerOnly ? me?.user?.roleName === "OWNER" : can(`${s.key}.view`))).map((s, i) => (
              <QuickTab
                key={s.key}
                href={s.href}
                title={s.title}
                meta={meta[s.key] ?? main(s.sub)}
                toneKey={s.tone}
                icon={s.key}
                featured={i === 0}
                badge={badge(s.key)}
              />
            ))}
          </QuickGrid>
        </>
      )}
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

export default function KitchenPage() {
  return (
    <Suspense>
      <KitchenHome />
    </Suspense>
  );
}
