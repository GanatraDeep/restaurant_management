"use client";

import { tr } from "@/lib/i18n/context";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, KitchenHeader } from "@/components/kitchen/kit";
import { OverviewTab, TrainingTab } from "@/components/sop/training-tab";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

function Training() {
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "overview" ? "overview" : "training";
  const { data: me } = useCurrentUser();
  if (me && !hasPermission(me.user, "kitchen.training.view")) return <EmptyState title={tr("Not allowed for your role")} sub={tr("Ask your owner to turn on Training for your role.")} />;
  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader back={{ href: "/sop", label: "Back to Kitchen" }} eyebrow="Kitchen · managers" title={{ en: "Training & Outlets", hi: "ट्रेनिंग और आउटलेट", gu: "તાલીમ અને આઉટલેટ્સ", mr: "प्रशिक्षण आणि आउटलेट" }} icon="training" />
      <div className="inline-flex w-fit rounded-lg bg-secondary p-1" role="tablist">
        {([["training", "Who read what"], ["overview", "Every outlet"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => router.replace(`/sop/training${k === "overview" ? "?tab=overview" : ""}`, { scroll: false })}
            className={cn("rounded-md px-3.5 py-1.5 text-sm font-medium", tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>{l}</button>
        ))}
      </div>
      {tab === "training" ? <TrainingTab /> : <OverviewTab />}
    </div>
  );
}

export default function TrainingPage() {
  return (
    <Suspense>
      <Training />
    </Suspense>
  );
}
