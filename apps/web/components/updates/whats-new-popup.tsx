"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UpdateBody } from "@/components/updates/update-body";
import { useMarkUpdatesRead, useUnreadUpdates } from "@/hooks/use-product-updates";

/**
 * Shown once per person when F Cartel has a new "What's new" note for them
 * (written by the F Cartel team when releasing an update).
 */
export function WhatsNewPopup() {
  const { data } = useUnreadUpdates();
  const markRead = useMarkUpdatesRead();
  const [dismissed, setDismissed] = useState(false);
  const notes = data ?? [];
  const open = notes.length > 0 && !dismissed;
  const close = () => {
    setDismissed(true);
    if (notes.length) markRead.mutate(notes.map((n) => n.id));
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> What&rsquo;s new in F Cartel
          </DialogTitle>
          <DialogDescription>
            {notes.length > 1 ? `${notes.length} updates since you last looked.` : "A new update is live."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {notes.map((n) => (
            <section key={n.id} className="flex flex-col gap-2 rounded-lg border border-border p-4">
              <h3 className="font-semibold text-foreground">{n.title}</h3>
              <UpdateBody text={n.body} />
            </section>
          ))}
        </div>
        <DialogFooter className="gap-2">
          <Link href="/whats-new" className={buttonVariants({ variant: "outline" })} onClick={close}>
            All updates
          </Link>
          <Button onClick={close}>Got it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
