"use client";

import { tr } from "@/lib/i18n/context";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, KitchenHeader, Lightbox, useBi } from "@/components/kitchen/kit";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, usePhotoLog } from "@/hooks/use-kitchen";
import { variantLabel } from "@/lib/sop";

/** Plated photos chefs sent from dish pages — compare them with the SOP photo. */
export default function PhotoLogPage() {
  const { data: me } = useCurrentUser();
  const manager = hasPermission(me?.user, "kitchen.photos.view");
  const canDelete = hasPermission(me?.user, "kitchen.photos.delete");
  const { branchId } = useBranch();
  const { data, isLoading } = usePhotoLog(manager);
  const { deletePhoto } = useKitchenActions(branchId);
  const { main } = useBi();
  const [open, setOpen] = useState<number | null>(null);
  if (me && !manager) return <EmptyState title={tr("Not allowed for your role")} sub={tr("Ask your owner to turn on the Photo Log for your role.")} />;
  const photos = data ?? [];
  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader back={{ href: "/sop", label: "Back to Kitchen" }} eyebrow="Kitchen · managers" title={{ en: "Photo Log", hi: "फोटो लॉग", gu: "ફોટો લોગ", mr: "फोटो लॉग" }}
        sub={{ en: "Plated photos chefs sent from a dish page (“Photo for approval”)", hi: "शेफ की भेजी प्लेटिंग फोटो", gu: "પ્લેટેડ ફોટા રસોઇયાઓએ ડીશ પેજ પરથી મોકલ્યા (“મંજૂરી માટે ફોટો”)", mr: "प्लेटेड फोटो शेफने डिश पृष्ठावरून पाठवले (“मंजूरीसाठी फोटो”)" }} icon="photos" />
      {isLoading ? (
        <Skeleton className="h-60 rounded-xl" />
      ) : photos.length === 0 ? (
        <EmptyState title={tr("No photos yet")} sub={tr("Chefs tap “Photo for approval” on a dish page after plating.")} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((p, i) => (
            <div key={p.id} className="overflow-hidden rounded-xl border border-border bg-card">
              <button type="button" className="block aspect-square w-full" onClick={() => setOpen(i)} aria-label={tr("Open photo")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
              </button>
              <div className="flex items-start justify-between gap-2 p-2.5">
                <div className="min-w-0">
                  <Link href={`/sop/${p.sop.id}`} className="block truncate text-sm font-semibold hover:underline">{main(p.sop.title)}</Link>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {p.byName} · {new Date(p.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    {p.variant ? ` · ${variantLabel(p.variant)}` : ""}
                  </p>
                </div>
                {canDelete && <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground" aria-label={tr("Delete photo")} onClick={() => confirm(tr("Delete this photo?")) && deletePhoto.mutate(p.id)}><Trash2 className="h-3.5 w-3.5" /></Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {open !== null && <Lightbox photos={photos.map((p) => p.url)} index={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
