"use client";

import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UpdateBody } from "@/components/updates/update-body";
import { useProductUpdates } from "@/hooks/use-product-updates";

export default function WhatsNewPage() {
  const { data, isLoading } = useProductUpdates();
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-[32px] font-semibold tracking-tight text-foreground">
          <Sparkles className="h-7 w-7 text-primary" /> What&rsquo;s new
        </h1>
        <p className="text-sm text-muted-foreground">New features in F Cartel and how to use them</p>
      </div>
      {isLoading ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : !data?.length ? (
        <Card className="p-6 text-sm text-muted-foreground">No updates yet.</Card>
      ) : (
        data.map((n) => (
          <Card key={n.id} className="flex flex-col gap-2 p-6">
            <p className="text-xs text-muted-foreground">
              {new Date(n.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            </p>
            <h2 className="text-lg font-semibold text-foreground">{n.title}</h2>
            <UpdateBody text={n.body} />
          </Card>
        ))
      )}
    </div>
  );
}
