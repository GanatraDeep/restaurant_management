"use client";

import { Check, Copy, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { LText } from "@nodedr-restaurant/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBranch } from "@/hooks/use-branch";
import { useSopActions, type SopFull } from "@/hooks/use-sop";
import { ApiError } from "@/lib/api";
import { T, first, second, tr, useI18n } from "@/lib/i18n/context";
import { BRAND } from "@/lib/kitchen";
import { ltext, variantLabel, whatsappUrl } from "@/lib/sop";
import { cn } from "@/lib/utils";

const PARTS = [
  ["ingredients", "Ingredients", "सामग्री"],
  ["steps", "Steps", "विधि"],
  ["dodont", "Do's & don'ts", "क्या करें / न करें"],
  ["notes", "Plating & packing notes", "प्लेटिंग / पैकिंग"],
  ["allergen", "Allergen note", "एलर्जन"],
  ["video", "Video links", "वीडियो लिंक"],
  ["audio", "Voice note link", "वॉइस नोट"],
] as const;
type Part = (typeof PARTS)[number][0];

/**
 * Share one dish with one person — only the parts you pick, as a message
 * (and photos) through the phone's share menu. No login, no link into the
 * app, nothing else of the kitchen. A read-only web link is optional.
 */
export function ShareSheet({ sop, photos, variant, onClose }: { sop: SopFull; photos: string[]; variant: string; onClose: () => void }) {
  const { locale } = useI18n();
  const { branchId } = useBranch();
  const { share } = useSopActions(branchId);
  const [parts, setParts] = useState<Part[]>(["ingredients", "steps", "dodont", "notes", "allergen"]);
  const [v, setV] = useState(variant);
  const [picked, setPicked] = useState<string[]>(photos.slice(0, 3));
  const [link, setLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const L = (t?: Partial<LText> | null) => (t ? ltext(t as LText, locale) : "");
  const on = (p: Part) => parts.includes(p);

  const build = (url?: string) => {
    const out: string[] = [`*${L(sop.title)}*${v ? ` — ${variantLabel(v)}` : sop.variants.length ? " — Regular" : ""}`];
    const visible = <T extends { only?: string[]; variants?: Record<string, { omit?: boolean; text?: Partial<LText>; qty?: string }> }>(l: T) =>
      !(l.only?.length && !l.only.includes(v)) && !(v && l.variants?.[v]?.omit);
    if (on("ingredients")) {
      const ing = sop.ingredients.filter(visible).map((i) => {
        const c = v ? i.variants?.[v] : undefined;
        return `• ${L(c?.text && L(c.text) ? c.text : i.name)}${(c?.qty || i.qty) ? ` — ${c?.qty || i.qty}` : ""}`;
      });
      if (ing.length) out.push("", "*Ingredients*", ...ing);
    }
    if (on("steps")) {
      const st = sop.steps.filter(visible).map((s, n) => {
        const c = v ? s.variants?.[v] : undefined;
        return `${n + 1}. ${L(c?.text && L(c.text) ? c.text : s.text)}`;
      });
      if (st.length) out.push("", "*Steps*", ...st);
    }
    if (on("dodont")) {
      if (sop.doList?.length) out.push("", "*Do*", ...sop.doList.map((d) => `✓ ${L(d)}`));
      if (sop.dontList?.length) out.push("", "*Don't*", ...sop.dontList.map((d) => `✕ ${L(d)}`));
    }
    const vm = (v && sop.variantMedia?.[v]) || {};
    if (on("notes")) {
      const plating = L(vm.plating) || L(sop.plating);
      const packing = L(vm.packingNotes) || L(sop.packingNotes);
      if (plating) out.push("", `*Plating:* ${plating}`);
      if (packing) out.push("", `*Packing:* ${packing}`);
    }
    if (on("allergen")) {
      const a = L(vm.allergenNotes) || L(sop.allergenNotes);
      if (a) out.push("", `*Allergens:* ${a}`);
    }
    const abs = (u: string) => (u.startsWith("http") ? u : `${window.location.origin}${u}`);
    if (on("video")) {
      const vids = [vm.videoUrl || sop.videoUrl, vm.cuttingVideoUrl || sop.cuttingVideoUrl].filter(Boolean) as string[];
      if (vids.length) out.push("", "*Video:*", ...vids.map(abs));
    }
    if (on("audio")) {
      const a = vm.audioUrl || sop.audioUrl;
      if (a) out.push("", `*Voice note:* ${abs(a)}`);
    }
    if (url) out.push("", url);
    return out.join("\n");
  };

  const go = async () => {
    setBusy(true);
    try {
      let url: string | undefined;
      if (link) {
        const r = await share.mutateAsync(sop.id);
        url = `${window.location.origin}/s/sop/${r.shareToken}`;
      }
      const text = build(url);
      const files: File[] = [];
      for (const [i, p] of picked.entries()) {
        try {
          const blob = await (await fetch(p)).blob();
          files.push(new File([blob], `${L(sop.title).replace(/[^\w]+/g, "-").toLowerCase()}-${i + 1}.${blob.type.split("/")[1] || "jpg"}`, { type: blob.type || "image/jpeg" }));
        } catch {
          /* skip a photo that won't load */
        }
      }
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.share && (files.length === 0 || nav.canShare?.({ files }))) {
        await nav.share({ text, ...(files.length ? { files } : {}) });
      } else if (nav.share) {
        await nav.share({ text });
        if (files.length) toast.message("This device can't attach photos — only the text was shared");
      } else {
        window.open(whatsappUrl(text), "_blank", "noopener");
      }
      onClose();
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast.error(e instanceof ApiError ? e.message : "Could not share");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(build());
    toast.success(tr("Copied — paste it in WhatsApp"));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{first("Share this SOP", "SOP शेयर करें")}{" "}<span className="text-sm font-normal text-muted-foreground">/ {second("Share this SOP", "SOP शेयर करें")}</span></DialogTitle>
          <DialogDescription><T s={"Send one dish to one person: only what you tick goes, as a message. They get no login and no way into the rest of your kitchen."} /></DialogDescription>
        </DialogHeader>
        {sop.variants.length > 0 && (
          <div className="flex gap-2" role="radiogroup" aria-label={tr("Version")}>
            {["", ...sop.variants].map((x) => (
              <button key={x || "regular"} type="button" role="radio" aria-checked={v === x} onClick={() => setV(x)}
                className={cn("flex-1 rounded-lg px-3 py-2 text-xs font-bold text-white", x === "" ? "bg-[#D9825F]" : "bg-[#3D8B49]", v === x ? "opacity-100" : "opacity-45")}>
                {x ? variantLabel(x) : "Regular"}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {PARTS.map(([k, en, hi]) => (
            <label key={k} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs", on(k) ? "border-[#AD4670] bg-[#F7E8EE] dark:bg-[#3b1f2b]" : "border-border")}>
              <input type="checkbox" checked={on(k)} onChange={(e) => setParts((p) => (e.target.checked ? [...p, k] : p.filter((x) => x !== k)))} />
              <span><b className="font-semibold">{first(en, hi)}</b><span className="block text-muted-foreground">{second(en, hi)}</span></span>
            </label>
          ))}
        </div>
        {photos.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-muted-foreground"><T s={"Photos to attach"} /></p>
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => {
                const sel = picked.includes(p);
                return (
                  <button key={p} type="button" aria-pressed={sel} onClick={() => setPicked((x) => (sel ? x.filter((y) => y !== p) : [...x, p]))}
                    className={cn("relative aspect-square overflow-hidden rounded-lg border-2", sel ? "border-[#AD4670]" : "border-border")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt="" className="h-full w-full object-cover" />
                    <span className={cn("absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-white", sel ? "bg-[#AD4670]" : "bg-black/50")}>{sel && <Check className="h-3 w-3" />}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} />
          <Link2 className="h-3.5 w-3.5" />{" "}<T s={"Also add a read-only web link to this dish (you can switch it off later)"} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button className={cn("flex-1 gap-1.5", BRAND)} disabled={busy} onClick={() => void go()}><Share2 className="h-4 w-4" /> {busy ? "Preparing…" : "Share"}</Button>
          <Button variant="outline" className="gap-1.5" onClick={() => void copy()}><Copy className="h-4 w-4" />{" "}<T s={"Copy text"} /></Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
