"use client";

import Link from "next/link";
import { use, useMemo, useState } from "react";
import { DemoCheckout } from "@/components/storefront/demo-checkout";
import { StoreApp } from "@/components/storefront/store-app";
import { DEMO_BOOKING_API } from "@/components/storefront/store-booking";
import { Drawer } from "@/components/storefront/store-ui";
import { demoStore } from "@/lib/storefront/store";
import { getTemplate, TEMPLATES } from "@/lib/storefront/templates";

export default function TemplateDemoPage({ params }: { params: Promise<{ template: string }> }) {
  const { template: id } = use(params);
  const template = getTemplate(id);
  const demo = useMemo(() => demoStore(template), [template]);
  const [account, setAccount] = useState(false);
  const idx = TEMPLATES.findIndex((t) => t.id === template.id);
  const prev = TEMPLATES[(idx - 1 + TEMPLATES.length) % TEMPLATES.length];
  const next = TEMPLATES[(idx + 1) % TEMPLATES.length];

  return (
    <StoreApp
      key={template.id}
      info={demo.info}
      menu={demo.menu}
      slug={`demo-${template.id}`}
      branchId="demo-branch"
      onBranchChange={() => undefined}
      icons={demo.icons}
      onOpenAccount={() => setAccount(true)}
      booking={DEMO_BOOKING_API}
      topBar={
        <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-900 px-4 py-2 text-xs text-white">
          <span>
            <b>Template demo:</b> {template.name} — {template.bestFor}
          </span>
          <span className="flex items-center gap-3">
            <Link href={`/s/demo/${prev.id}`} className="underline">← {prev.name}</Link>
            <Link href="/store-templates" className="font-semibold underline">All templates</Link>
            <Link href={`/s/demo/${next.id}`} className="underline">{next.name} →</Link>
          </span>
        </div>
      }
      renderCheckout={({ cart, subtotal, close, clearCart }) => (
        <DemoCheckout
          cart={cart}
          subtotal={subtotal}
          onClose={close}
          onDone={() => {
            clearCart();
            close();
          }}
        />
      )}
      extra={
        <Drawer open={account} onClose={() => setAccount(false)} title="Rewards (demo)">
          <div className="flex flex-col gap-3 text-sm">
            <div className="rounded-[var(--sf-radius)] bg-[var(--sf-primary)] p-5 text-[var(--sf-on-primary)]">
              <div className="text-xs uppercase tracking-wider opacity-80">{demo.info.branches[0].loyalty?.name}</div>
              <div className="mt-1 font-semibold">Gold member</div>
              <div className="mt-2 text-4xl font-extrabold">420 pts</div>
              <div className="opacity-90">Worth ₹420 · spend ₹1,800 more to reach Platinum</div>
            </div>
            <p className="text-[var(--sf-muted)]">
              Signed-in customers see their points, tier, rewards, referral code and past orders here, and can reorder in one tap.
            </p>
          </div>
        </Drawer>
      }
    />
  );
}
