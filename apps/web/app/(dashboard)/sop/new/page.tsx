"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SopEditor } from "@/components/sop/sop-editor";

function NewSop() {
  // ?cat= from the Dish Library section the owner was in.
  const cat = useSearchParams().get("cat") ?? undefined;
  return <SopEditor initialCategoryId={cat} />;
}

export default function NewSopPage() {
  return (
    <Suspense>
      <NewSop />
    </Suspense>
  );
}
