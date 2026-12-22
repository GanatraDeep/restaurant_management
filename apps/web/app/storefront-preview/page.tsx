"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { DemoCheckout } from "@/components/storefront/demo-checkout";
import { StoreApp } from "@/components/storefront/store-app";
import type { BookingApi } from "@/components/storefront/store-booking";
import type { FloorPlan } from "@/components/storefront/store-floor-picker";
import { api, ApiError } from "@/lib/api";
import type { StoreInfo, StoreMenu } from "@/lib/storefront/store";

/**
 * The owner's own store, published or not, for the editor's preview frame.
 * The editor posts unsaved changes here (window.postMessage) so the preview
 * updates while they type. Ordering is simulated.
 */
export default function StorefrontPreviewPage() {
  const [draft, setDraft] = useState<Partial<StoreInfo["storefront"]> | null>(null);
  const [branchId, setBranchId] = useState("");
  const info = useQuery({
    queryKey: ["storefront", "preview"],
    queryFn: () => api.get<StoreInfo>("/storefront/preview"),
    retry: false,
  });
  const activeBranch = branchId || info.data?.branches[0]?.id || "";
  const menu = useQuery({
    queryKey: ["storefront", "preview-menu", activeBranch],
    queryFn: () => api.get<StoreMenu>(`/storefront/preview/menu/${activeBranch}`),
    enabled: !!activeBranch,
  });

  // Real open times, but nothing is booked from the preview.
  const booking = useMemo<BookingApi>(
    () => ({
      loadSlots: (id, date) => api.get<{ slots: string[] }>(`/storefront/preview/booking-slots/${id}?date=${date}`),
      loadFloorPlan: (id, q) =>
        api.get<FloorPlan>(
          `/storefront/preview/floor-plan/${id}?date=${q.date}&time=${encodeURIComponent(q.time)}&guests=${q.guests}`,
        ),
    }),
    [],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; storefront?: Partial<StoreInfo["storefront"]> };
      if (d?.type === "storefront-draft" && d.storefront) setDraft(d.storefront);
    };
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: "storefront-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (info.isLoading) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading preview…</div>;
  }
  if (info.error || !info.data) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {info.error instanceof ApiError ? info.error.message : "Could not load the preview"}
      </div>
    );
  }
  const store: StoreInfo = draft ? { ...info.data, storefront: { ...info.data.storefront, ...draft } } : info.data;
  if (!store.branches.length) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center text-sm text-muted-foreground">
        No outlet is listed on the online store. Turn one on under Ordering.
      </div>
    );
  }

  return (
    <StoreApp
      key={`${store.storefront.template}-${activeBranch}`}
      info={store}
      menu={menu.data}
      menuLoading={menu.isLoading}
      slug="owner-preview"
      branchId={activeBranch}
      onBranchChange={setBranchId}
      onOpenAccount={() => undefined}
      booking={booking}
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
    />
  );
}
