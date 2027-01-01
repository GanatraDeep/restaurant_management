"use client";

import {
  AlertTriangle,
  Archive,
  Camera,
  CheckCircle2,
  Clock,
  History,
  Pencil,
  Share2,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { priceFor, type LText, type SopLang, type SopLine, type VariantChange } from "@nodedr-restaurant/types";
import { Bi, Carousel, KitchenHeader, ScrollAids, Thumbs, useBi, VegMark } from "@/components/kitchen/kit";
import { CostSummary, IngredientCost, useCostEditor } from "@/components/kitchen/dish-cost";
import { PrepLineDetail, PrepPanel } from "@/components/kitchen/prep-parts";
import { ShareSheet } from "@/components/kitchen/share-sheet";
import { SopHistoryDialog } from "@/components/sop/sop-history-dialog";
import { SopQuizDialog } from "@/components/sop/sop-quiz-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions } from "@/hooks/use-kitchen";
import { uploadSopPhoto, useSopActions, type SopFull } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";
import { T, dual, first, second, tr, useI18n } from "@/lib/i18n/context";
import { BRAND, JAIN_POINTS, tone, videoEmbed } from "@/lib/kitchen";
import { ltext, variantLabel } from "@/lib/sop";
import { cn } from "@/lib/utils";
import { useKitchenCan } from "@/hooks/use-kitchen-access";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

/** Lines of a list as cooked for a variant ("" = regular), with the original index. */
function linesFor<T extends { only?: string[]; variants?: Record<string, VariantChange> }>(list: T[], variant: string) {
  return list.flatMap((line, index) => {
    if (line.only?.length && !line.only.includes(variant)) return [];
    const c = variant ? line.variants?.[variant] : undefined;
    if (c?.omit) return [];
    return [{ line, index, change: c, onlyHere: !!(variant && line.only?.length) }];
  });
}

function SectionHead({ title }: { title: LText }) {
  return (
    <div className="mb-2">
      <h2 className="text-[15px] font-bold text-foreground"><Bi t={title} subClassName="text-xs" /></h2>
    </div>
  );
}

function NoteBox({ title, text }: { title: LText; text?: Partial<LText> | null }) {
  const { main } = useBi();
  if (!text || !main(text)) return null;
  return (
    <section>
      <SectionHead title={title} />
      <div className="rounded-xl border border-border bg-card p-3.5 text-sm leading-relaxed text-muted-foreground"><Bi t={text} /></div>
    </section>
  );
}

function LinesSheet({
  kind,
  lines,
  open,
  onClose,
  manager,
  onCost,
}: {
  kind: "accompaniments" | "packaging";
  lines: { line: SopLine; index: number }[];
  open: boolean;
  onClose: () => void;
  manager: boolean;
  onCost: (index: number, cost: number | null) => void;
}) {
  const isPack = kind === "packaging";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <Bi t={isPack ? { en: "Packaging", hi: "पैकेजिंग", gu: "પેકેજિંગ", mr: "पॅकेजिंग" } : { en: "Accompaniments / dressing / sauce", hi: "साथ में सॉस / ड्रेसिंग", gu: "સાથોસાથ / ડ્રેસિંગ / ચટણી", mr: "साथीदार / ड्रेसिंग / सॉस" }} subClassName="text-xs" />
          </DialogTitle>
        </DialogHeader>
        {lines.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground"><T s={"Nothing added yet."} /></p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {lines.map(({ line, index }) => (
              <li key={index} className={cn("flex flex-col gap-2 rounded-xl border p-3", isPack ? tone("cardboard").tile : tone("gold").tile, "border-border")}>
                <div className="flex items-start justify-between gap-3">
                  <Bi t={line.name} className="text-sm font-semibold text-foreground" />
                  {line.qty && <span className="shrink-0 font-mono text-sm font-semibold text-[#AD4670]">{line.qty}</span>}
                </div>
                {line.details && <Bi t={line.details} className="text-xs text-muted-foreground" />}
                <Thumbs photos={line.photos ?? []} />
                {manager && (
                  <label className="flex w-fit items-center gap-1 rounded-lg border border-[#E4D9C6] bg-card px-2 py-1 text-xs">
                    <span className="font-semibold text-muted-foreground"><T s={"Cost per plate ₹"} /></span>
                    <input
                      aria-label={`Cost of ${ltext(line.name as LText, "en")}`}
                      inputMode="decimal"
                      className="w-16 bg-transparent font-bold outline-none"
                      placeholder="0"
                      defaultValue={line.cost ?? ""}
                      onChange={(e) => onCost(index, e.target.value.trim() === "" ? null : Number(e.target.value.replace(/[^\d.]/g, "")))}
                    />
                  </label>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

type MediaTab = "photo" | "video" | "cutting" | "audio";

export function DishPage({ sop, manager }: { sop: SopFull; manager: boolean }) {
  const can = useKitchenCan();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { main, sub } = useBi();
  const { branchId } = useBranch();
  const sopActions = useSopActions(branchId);
  const kitchen = useKitchenActions(branchId);
  const [variantKey, setVariant] = useState<string>("");
  const [tab, setTab] = useState<MediaTab>("photo");
  const [jainPanel, setJainPanel] = useState(false);
  const [sheet, setSheet] = useState<"accompaniments" | "packaging" | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const cost = useCostEditor(sop.id, {
    menuPrice: sop.menuPrice != null ? Number(sop.menuPrice) : null,
    channelPrices: sop.channelPrices ?? [],
    ingredients: sop.ingredients,
    accompaniments: sop.accompaniments,
    packaging: sop.packaging,
    costExtras: sop.costExtras ?? [],
  });

  const variant = variantKey;
  const jain = variant === "JAIN";
  const vm = (variant && sop.variantMedia?.[variant]) || {};
  const photos = vm.photos?.length ? vm.photos : sop.photos?.length ? sop.photos : sop.coverUrl ? [sop.coverUrl] : [];
  const videoUrl = vm.videoUrl || sop.videoUrl || "";
  const cuttingPhotos = vm.cuttingPhotos?.length ? vm.cuttingPhotos : sop.cuttingPhotos ?? [];
  const cuttingVideo = vm.cuttingVideoUrl || sop.cuttingVideoUrl || "";
  const audioUrl = vm.audioUrl || sop.audioUrl || "";
  const pick = (a?: Partial<LText> | null, b?: Partial<LText> | null) => (a && main(a) ? a : b);

  const ingredients = linesFor(cost.state.ingredients, variant);
  const steps = linesFor(sop.steps, variant);
  const accompaniments = linesFor(cost.state.accompaniments, variant);
  const packaging = linesFor(cost.state.packaging, variant);
  const cat = sop.sopCategory;
  // The version's own menu price (Jain can differ).
  const price = priceFor(cost.state, "", variant);

  const markRead = () => {
    if (sop.quiz.length > 0) return setQuizOpen(true);
    sopActions.ack.mutate({ id: sop.id, answers: [] }, { onSuccess: () => toast.success(t("sop.readSaved")), onError: (e) => toast.error(errMsg(e)) });
  };
  const archive = () => {
    if (!confirm(t("sop.archiveConfirm", { name: ltext(sop.title, "en") }))) return;
    sopActions.archiveSop.mutate(sop.id, { onSuccess: () => { toast.success(t("sop.archived")); router.push("/sop/dishes"); }, onError: (e) => toast.error(errMsg(e)) });
  };
  const sendPhoto = async (file?: File) => {
    if (!file) return;
    setSending(true);
    try {
      const { url } = await uploadSopPhoto(file);
      await kitchen.addPhoto.mutateAsync({ sopId: sop.id, url, variant: variant || null });
      toast.success(tr("Photo sent to the photo log — your manager can see it"));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSending(false);
      if (camRef.current) camRef.current.value = "";
    }
  };

  const media = (() => {
    if (tab === "photo") return <Carousel photos={photos} empty={<MediaEmpty en="No photo yet" hi="अभी कोई फोटो नहीं" />} />;
    if (tab === "video" || tab === "cutting") {
      const url = tab === "video" ? videoUrl : cuttingVideo;
      const v = videoEmbed(url);
      return (
        <div>
          {v ? (
            v.kind === "iframe" ? (
              <iframe src={v.src} title={tr("Video")} className="aspect-[16/10] w-full bg-black" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            ) : (
              <video src={v.src} controls preload="metadata" className="aspect-[16/10] w-full bg-black" />
            )
          ) : url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="flex aspect-[16/10] items-center justify-center text-sm font-semibold text-[#AD4670] underline"><T s={"Open the video"} /></a>
          ) : tab === "video" || !cuttingPhotos.length ? (
            <MediaEmpty en={tab === "video" ? "No prep video yet" : "No cutting video or photos yet"} hi={tab === "video" ? "अभी कोई वीडियो नहीं" : "अभी कटिंग वीडियो/फोटो नहीं"} />
          ) : null}
          {tab === "cutting" && cuttingPhotos.length > 0 && <div className="p-3"><Thumbs photos={cuttingPhotos} /></div>}
        </div>
      );
    }
    return audioUrl ? (
      <div className="flex flex-col items-center gap-3 px-4 py-7">
        <Volume2 className="h-6 w-6 text-[#AD4670]" />
        <p className="text-sm font-semibold"><Bi t={{ en: "Chef's voice note", hi: "शेफ का वॉइस नोट", gu: "રસોઇયાની વૉઇસ નોંધ", mr: "शेफची व्हॉइस नोट" }} /></p>
        <audio controls preload="none" src={audioUrl} className="w-full max-w-sm" />
      </div>
    ) : (
      <MediaEmpty en="No voice note yet" hi="अभी कोई वॉइस नोट नहीं" />
    );
  })();

  return (
    <div className={cn("-mx-4 flex flex-col gap-5 px-4 pb-10 transition-colors sm:-mx-6 sm:px-6", jain && "bg-[#F2FAE4] dark:bg-[#18240f]")}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pt-1">
        <KitchenHeader
          back={{ href: cat ? `/sop/dishes?cat=${cat.id}` : "/sop/dishes", label: cat ? `Back to ${main(cat.name)}` : "Back to Dish Library" }}
          eyebrow={cat ? `${cat.code ?? ""} · ${main(cat.name)}` : sop.category ?? undefined}
          title={sop.title}
        />

        <div className="-mt-2 flex flex-wrap items-center gap-1.5">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold", tone("veg").tile, tone("veg").text)}>
            <VegMark className="text-[11px]" /> {dual("VEGETARIAN", "शाकाहारी", " · ")}
          </span>
          {sop.isPrep && <span className="rounded-full bg-[#F4E8D3] px-2.5 py-1 font-mono text-[10px] font-bold text-[#7a5410] dark:bg-[#3a2e14] dark:text-[#f2cd7a]"><T s={"PREP RECIPE"} /></span>}
          {price != null && !sop.isPrep && <span className="rounded-full bg-secondary px-2.5 py-1 font-mono text-[10px] font-semibold text-muted-foreground">₹{price}</span>}
          {sop.prepMinutes ? <span className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-mono text-[10px] text-muted-foreground"><Clock className="h-3 w-3" /> {sop.prepMinutes} min</span> : null}
          <span className="rounded-full bg-secondary px-2.5 py-1 font-mono text-[10px] text-muted-foreground">v{sop.version}</span>
          {sop.variants.includes("JAIN") && (
            <button type="button" onClick={() => setJainPanel((o) => !o)} className="rounded-full bg-[#3D8B49] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#2f7139]" aria-expanded={jainPanel}>
              ✓ {dual("JAIN", "जैन", " ")}
            </button>
          )}
        </div>

        {jainPanel && (
          <div className="rounded-xl border border-[#3D8B49] bg-[#E7F3E8] p-3.5 text-[13px] text-[#1E4620] dark:bg-[#17301b] dark:text-[#bfe6c5]">
            <p className="mb-2 font-bold">{first("Jain prep — critical points", "जैन प्रेप — ज़रूरी बातें")}{" "}<span className="font-normal">/ {second("Jain prep — critical points", "जैन प्रेप — ज़रूरी बातें")}</span></p>
            <ul className="flex list-disc flex-col gap-2 pl-4">{JAIN_POINTS.map((p) => <li key={p.en}><Bi t={p} subClassName="!text-current opacity-80" /></li>)}</ul>
          </div>
        )}

        {sop.isPrep ? (
          <PrepPanel sop={sop} state={cost.state} manager={manager} />
        ) : manager && (
          <CostSummary state={cost.state} variant={variant} onPrice={cost.setPrice} onChannelPrice={cost.setChannelPrice} onExtras={cost.setExtras} />
        )}

        {sop.variants.length > 0 && (
          <div role="radiogroup" aria-label={tr("Version")} className="flex gap-2.5">
            {["", ...sop.variants].map((v) => (
              <button
                key={v || "regular"}
                type="button"
                role="radio"
                aria-checked={variant === v}
                onClick={() => setVariant(v)}
                className={cn(
                  "flex-1 rounded-xl px-3 py-2.5 text-[13px] font-extrabold tracking-wide text-white transition-opacity",
                  v === "" ? "bg-[#D9825F]" : v === "JAIN" ? "bg-[#3D8B49]" : "bg-[#7C6FB0]",
                  variant === v ? "opacity-100 shadow-md" : "opacity-50",
                )}
              >
                {v === "" ? first("REGULAR", "रेगुलर") : v === "JAIN" ? first("JAIN", "जैन") : variantLabel(v).toUpperCase()}
                <span className="block text-[10.5px] font-normal opacity-90">{v === "" ? second("REGULAR", "रेगुलर") : v === "JAIN" ? second("JAIN", "जैन") : ""}</span>
              </button>
            ))}
          </div>
        )}

        {(sop.description && main(sop.description)) || (sop.servingFormat && main(sop.servingFormat)) ? (
          <div className="flex flex-col gap-1.5">
            {sop.description && main(sop.description) && <div className="rounded-xl border border-border bg-card p-3.5 text-sm italic text-muted-foreground"><Bi t={sop.description} subClassName="not-italic" /></div>}
            {sop.servingFormat && main(sop.servingFormat) && <p className="text-[13px] text-muted-foreground"><Bi t={sop.servingFormat} /></p>}
          </div>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div role="tablist" aria-label={tr("Media")} className="flex overflow-x-auto border-b border-border">
            {([
              ["photo", "PHOTO", "फोटो"],
              ["video", "PREP VIDEO", "वीडियो"],
              ["cutting", "CUTTING", "कटिंग"],
              ["audio", "AUDIO", "ऑडियो"],
            ] as const).map(([k, en, hi]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("min-w-20 flex-1 whitespace-nowrap px-1 py-2 text-center font-mono text-[10.5px]", tab === k ? "bg-card font-bold text-[#AD4670]" : "bg-secondary/60 text-muted-foreground")}>
                {first(en, hi)}<span className="block font-sans">{second(en, hi)}</span>
              </button>
            ))}
          </div>
          {media}
        </div>

        {(can("dishes.edit") || can("dishes.delete") || can("dishes.share")) && (
          <div className="flex flex-wrap gap-2">
            {can("dishes.edit") && (
              <>
                <Link href={`/sop/${sop.id}/edit`}><Button variant="outline" size="sm" className="gap-1.5"><Pencil className="h-4 w-4" />{" "}<T s={"Edit SOP"} /></Button></Link>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setHistoryOpen(true)}><History className="h-4 w-4" /> {t("sop.history")}</Button>
              </>
            )}
            {can("dishes.delete") && <Button variant="outline" size="sm" className="gap-1.5 border-[#C9524F] text-[#C9524F]" onClick={archive}><Archive className="h-4 w-4" />{" "}<T s={"Remove dish"} /></Button>}
            {can("dishes.share") && (
              <Button size="sm" className={cn("w-full gap-1.5 sm:ml-auto sm:w-auto", BRAND)} onClick={() => setShareOpen(true)}>
                <Share2 className="h-4 w-4" />{" "}{first("Share this SOP", "शेयर करें")}{" "}<span className="font-normal opacity-85">/ {second("Share this SOP", "शेयर करें")}</span>
              </Button>
            )}
          </div>
        )}

        {can("dishes.photo") && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-secondary/40 p-3">
          <p className="min-w-44 flex-1 text-xs text-muted-foreground">
            <Bi t={{ en: `Chef: plated the dish${sop.variants.length ? ` (${variant ? variantLabel(variant) : "Regular"})` : ""}? Snap it here — it goes to the photo log for the owner.`, hi: "प्लेटिंग हो गई? यहां फोटो लें — ओनर के फोटो लॉग में जाएगी।" }} />
          </p>
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void sendPhoto(e.target.files?.[0])} />
          <Button size="sm" className={cn("gap-1.5", BRAND)} disabled={sending} onClick={() => camRef.current?.click()}>
            <Camera className="h-4 w-4" /> {sending ? "Sending…" : "Photo for approval"}
          </Button>
        </div>}

        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => setSheet("accompaniments")} className="flex min-h-20 flex-col justify-center rounded-xl bg-[#C4922B] p-3 text-left text-white">
            <span className="text-[13px] font-extrabold leading-tight">{first("Accompaniments / Dressing / Sauce", "साथ में सॉस/ड्रेसिंग")}</span>
            <span className="text-[11px] opacity-90">{second("Accompaniments / Dressing / Sauce", "साथ में सॉस/ड्रेसिंग")}</span>
            <span className="mt-1.5 font-mono text-[10px] opacity-90">{accompaniments.length} item{accompaniments.length === 1 ? "" : "s"}</span>
          </button>
          <button type="button" onClick={() => setSheet("packaging")} className="flex min-h-20 flex-col justify-center rounded-xl bg-[#8B6339] bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.09)_0px,rgba(255,255,255,0.09)_2px,transparent_2px,transparent_9px)] p-3 text-left text-white">
            <span className="text-[13px] font-extrabold leading-tight">{first("Packaging", "पैकेजिंग")}</span>
            <span className="text-[11px] opacity-90">{second("Packaging", "पैकेजिंग")}</span>
            <span className="mt-1.5 font-mono text-[10px] opacity-90">{packaging.length} item{packaging.length === 1 ? "" : "s"}</span>
          </button>
        </div>

        <section>
          <SectionHead title={{ en: "Ingredients", hi: "सामग्री", gu: "ઘટકો", mr: "साहित्य" }} />
          <ul className="rounded-xl border border-border bg-card px-3.5">
            {ingredients.length === 0 && <li className="py-3 text-sm text-muted-foreground"><Bi t={{ en: "Not added yet — the owner can fill this in via Edit SOP.", hi: "अभी जोड़ा नहीं गया — ओनर Edit SOP से जोड़ सकते हैं।", gu: "હજી ઉમેર્યું નથી — માલિક આને એડિટ SOP દ્વારા ભરી શકે છે.", mr: "अद्याप जोडलेले नाही — मालक हे संपादन SOP द्वारे भरू शकतात." }} /></li>}
            {ingredients.map(({ line, index, change, onlyHere }) => {
              const name = change?.text && main(change.text) ? change.text : line.name;
              const qty = change?.qty || line.qty;
              const changed = !!(change?.text || change?.qty || onlyHere);
              return (
                <li key={index} className={cn("border-b border-border py-2.5 last:border-0", changed && "-mx-3.5 bg-[#E7F3E8]/70 px-3.5 dark:bg-[#17301b]/70")}>
                  <div className="flex justify-between gap-3 font-mono text-[13px]">
                    <span className="font-sans font-medium text-foreground">{main(name)}</span>
                    {qty && <span className="whitespace-nowrap font-semibold text-[#AD4670]">{qty}{line.unit ? ` ${line.unit}` : ""}</span>}
                  </div>
                  {sub(name) && <p className="mt-0.5 text-xs text-muted-foreground" lang="hi">{sub(name)}</p>}
                  {line.prepId && <PrepLineDetail line={{ ...line, qty }} prep={sop.preps?.find((p) => p.id === line.prepId)} />}
                  {manager && <IngredientCost ing={line} fromPrep={!!line.prepId} onChange={(p) => cost.setIngredient(index, p)} />}
                </li>
              );
            })}
          </ul>
        </section>

        {(sop.doList?.length || sop.dontList?.length) ? (
          <section>
            <SectionHead title={{ en: "What to do / what not to do", hi: "क्या करें / क्या न करें", gu: "શું કરવું/શું ન કરવું", mr: "काय करावे/काय करू नये" }} />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-[#3D8B49] bg-[#E7F3E8] p-3.5 text-[13px] text-[#1E4620] dark:bg-[#17301b] dark:text-[#bfe6c5]">
                <p className="mb-2 font-bold">{dual("✓ DO", "करें", " — ")}</p>
                <ul className="flex list-disc flex-col gap-2 pl-4">{(sop.doList ?? []).map((d, i) => <li key={i}><Bi t={d} subClassName="!text-current opacity-80" /></li>)}</ul>
              </div>
              <div className="rounded-xl border border-[#C9524F] bg-[#FBEAE3] p-3.5 text-[13px] text-[#7A2610] dark:bg-[#3a1d18] dark:text-[#f2c1bf]">
                <p className="mb-2 font-bold">{dual("✕ DON'T", "न करें", " — ")}</p>
                <ul className="flex list-disc flex-col gap-2 pl-4">{(sop.dontList ?? []).map((d, i) => <li key={i}><Bi t={d} subClassName="!text-current opacity-80" /></li>)}</ul>
              </div>
            </div>
          </section>
        ) : null}

        <section>
          <SectionHead title={{ en: "Preparation steps", hi: "बनाने की विधि", gu: "તૈયારીના પગલાં", mr: "तयारीचे टप्पे" }} />
          <ol className="rounded-xl border border-border bg-card px-3.5">
            {steps.length === 0 && <li className="py-3 text-sm text-muted-foreground"><Bi t={{ en: "Not added yet — the owner can fill this in via Edit SOP.", hi: "अभी जोड़ा नहीं गया — ओनर Edit SOP से जोड़ सकते हैं।", gu: "હજી ઉમેર્યું નથી — માલિક આને એડિટ SOP દ્વારા ભરી શકે છે.", mr: "अद्याप जोडलेले नाही — मालक हे संपादन SOP द्वारे भरू शकतात." }} /></li>}
            {steps.map(({ line, index, change, onlyHere }, n) => {
              const text = change?.text && main(change.text) ? change.text : line.text;
              return (
                <li key={index} className={cn("flex gap-3 border-b border-border py-2.5 last:border-0", line.critical && "-mx-3.5 bg-amber-50 px-3.5 dark:bg-amber-500/10", (change?.text || onlyHere) && "-mx-3.5 bg-[#E7F3E8]/70 px-3.5 dark:bg-[#17301b]/70")}>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-secondary font-mono text-[11px] font-bold text-[#AD4670]">{n + 1}</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <p className="text-[13.5px] leading-relaxed text-foreground">
                      {main(text)}
                      {sub(text) && <span className="mt-0.5 block text-[0.87em] text-muted-foreground" lang="hi">{sub(text)}</span>}
                    </p>
                    {(line.minutes || line.critical) && (
                      <div className="flex flex-wrap gap-3 text-xs font-medium">
                        {line.minutes ? <span className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3.5 w-3.5" /> {line.minutes} min</span> : null}
                        {line.critical && <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" /> {t("sop.critical")}</span>}
                      </div>
                    )}
                    {line.photoUrl && <Thumbs photos={[line.photoUrl]} />}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <NoteBox title={{ en: "Plating notes", hi: "प्लेटिंग नोट्स", gu: "પ્લેટિંગ નોંધો", mr: "प्लेटिंग नोट्स" }} text={pick(vm.plating, sop.plating)} />
        <NoteBox title={{ en: "Packing notes (delivery)", hi: "पैकिंग नोट्स", gu: "પેકિંગ નોટ્સ (ડિલિવરી)", mr: "पॅकिंग नोट्स (वितरण)" }} text={pick(vm.packingNotes, sop.packingNotes)} />
        <NoteBox title={{ en: "Allergen notes", hi: "एलर्जन नोट्स", gu: "એલર્જન નોંધો", mr: "ऍलर्जीन नोट्स" }} text={pick(vm.allergenNotes, sop.allergenNotes)} />

        <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          {sop.myAck ? (
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" /> {t("sop.youRead", { version: sop.version })}
              {sop.myAck.quizTotal ? ` · ${t("sop.quizScore", { score: sop.myAck.quizScore ?? 0, total: sop.myAck.quizTotal })}` : ""}
            </p>
          ) : (
            <>
              <div>
                <p className="font-medium text-foreground">{t("sop.readQuestion")}</p>
                <p className="text-sm text-muted-foreground">{sop.quiz.length > 0 ? t("sop.readHintQuiz", { count: sop.quiz.length }) : t("sop.readHint")}</p>
              </div>
              <Button className={cn("gap-1.5", BRAND)} onClick={markRead} disabled={sopActions.ack.isPending}><CheckCircle2 className="h-4 w-4" /> {t("sop.iHaveRead")}</Button>
            </>
          )}
        </div>
        {sop.updatedByName && (
          <p className="text-xs text-muted-foreground">{t("sop.updatedBy", { name: sop.updatedByName, date: new Date(sop.updatedAt).toLocaleDateString() })}</p>
        )}
      </div>

      <LinesSheet kind="accompaniments" lines={accompaniments} open={sheet === "accompaniments"} onClose={() => setSheet(null)} manager={manager} onCost={(i, c) => cost.setLineCost("accompaniments", i, c)} />
      <LinesSheet kind="packaging" lines={packaging} open={sheet === "packaging"} onClose={() => setSheet(null)} manager={manager} onCost={(i, c) => cost.setLineCost("packaging", i, c)} />
      {shareOpen && <ShareSheet sop={sop} photos={photos} variant={variant} onClose={() => setShareOpen(false)} />}
      {quizOpen && <SopQuizDialog sopId={sop.id} quiz={sop.quiz} lang={(["en", "hi", "gu", "mr"].includes(locale) ? locale : "en") as SopLang} onClose={() => setQuizOpen(false)} />}
      {historyOpen && <SopHistoryDialog sopId={sop.id} onClose={() => setHistoryOpen(false)} />}
      <ScrollAids backHref={cat ? `/sop/dishes?cat=${cat.id}` : "/sop/dishes"} backLabel="Back" />
    </div>
  );
}

function MediaEmpty({ en, hi }: { en: string; hi: string }) {
  return (
    <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 p-5 text-center text-[12.5px] text-muted-foreground">
      <VegMark className="text-base opacity-60" />
      {first(en, hi)}
      <span className="text-[0.87em]">{second(en, hi)}</span>
    </div>
  );
}

