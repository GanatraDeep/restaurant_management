"use client";

import { T } from "@/lib/i18n/context";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Languages } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api";

interface TranslateStatus {
  enabled: boolean;
  waiting: number;
  translatedLines: number;
  pausedUntil: string | null;
  lastError: string | null;
}

/**
 * Kitchen content in Hindi, Gujarati and Marathi. New and edited text is
 * translated on its own within a minute; this translates what was there
 * before. A line someone wrote by hand in a language is never replaced.
 */
export function TranslateButton() {
  const [open, setOpen] = useState(false);
  const { data: st, refetch } = useQuery({
    queryKey: ["sop", "translate"],
    queryFn: () => api.get<TranslateStatus>("/sop/translate/status"),
    enabled: open,
    refetchInterval: open ? 5000 : false,
  });
  const all = useMutation({
    mutationFn: () => api.post<{ queued: number }>("/sop/translate/all"),
    onSuccess: (r) => {
      toast.success(`Translating ${r.queued} dishes and pages in the background`);
      void refetch();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not start"),
  });

  return (
    <>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
        <Languages className="h-4 w-4" />{" "}<T s={"Translate"} />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kitchen content in हिंदी, ગુજરાતી, मराठी</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-muted-foreground">
              <T s={"Write in English; dishes, steps, pages, checklists and playbooks are translated into Hindi, Gujarati and Marathi by themselves, usually within a minute of saving. Each person sees their own language (top bar → language)."} />
            </p>
            <p className="text-muted-foreground">
              <T s={"A translation you correct by hand is kept. If you change the English later, only the machine translations are redone."} />
            </p>
            {st && (
              <div className="rounded-lg border border-border bg-secondary/40 p-3">
                {!st.enabled ? (
                  <p><T s={"Translation is switched off on this server."} /></p>
                ) : st.pausedUntil ? (
                  <p className="text-[#b9643f]">{st.lastError ?? "Paused"} — {st.waiting} waiting.</p>
                ) : st.waiting > 0 ? (
                  <p><T s={"Translating…"} />{" "}{st.waiting} dish{st.waiting === 1 ? "" : "es"} / pages left · {st.translatedLines}{" "}<T s={"lines done."} /></p>
                ) : (
                  <p><T s={"Up to date"} />{st.translatedLines ? ` · ${st.translatedLines} lines translated` : ""}.</p>
                )}
              </div>
            )}
            <Button disabled={all.isPending || !!st?.waiting} onClick={() => all.mutate()} className="gap-1.5">
              <Languages className="h-4 w-4" />{" "}<T s={"Translate everything now"} />
            </Button>
            <p className="text-xs text-muted-foreground"><T s={"Uses Google Translate. Machine translation can be wrong — check key recipes and fix any line by editing it."} /></p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
