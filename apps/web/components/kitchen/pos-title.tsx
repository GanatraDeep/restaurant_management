"use client";

import { dual } from "@/lib/i18n/context";

import type { ReactNode } from "react";
import { Bi, SectionIcon } from "@/components/kitchen/kit";
import { SHELL_NAV } from "@/components/kitchen/shell";

/**
 * Page heading for the POS screens in Rasoi OS's look: the section's icon on
 * its pastel tile, a "POS" eyebrow and the title in two languages (the same
 * as the kitchen pages' KitchenHeader).
 */
export function PosTitle({ section, sub, children }: { section: string; sub?: ReactNode; children?: ReactNode }) {
  const item = SHELL_NAV.find((n) => n.key === section);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <SectionIcon section={section} size="lg" className="mt-0.5" />
      <div className="min-w-0">
        <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{dual("POS", "बिलिंग", " · ")}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
          {item ? <Bi t={item.label} subClassName="text-sm" /> : section}
        </h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
        {children}
      </div>
    </div>
  );
}
