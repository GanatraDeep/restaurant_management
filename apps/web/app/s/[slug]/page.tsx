"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Store } from "lucide-react";
import { StoreAccount, StoreLogin } from "@/components/storefront/store-account";
import { StoreApp } from "@/components/storefront/store-app";
import type { BookingApi, BookingResult } from "@/components/storefront/store-booking";
import type { FloorPlan } from "@/components/storefront/store-floor-picker";
import { StoreCheckout } from "@/components/storefront/store-checkout";
import { ApiError } from "@/lib/api";
import {
  addToCart,
  cartKey,
  readJson,
  sessionKey,
  writeJson,
  type ShopperSession,
  type StoreCartLine,
  type StoreInfo,
  type StoreMenu,
} from "@/lib/storefront/store";
import { storeFetch } from "@/lib/storefront/store-api";

const branchKey = (slug: string) => `fcartel:shopbranch:${slug}`;

export default function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const qc = useQueryClient();
  const [session, setSession] = useState<ShopperSession | null>(null);
  const [branchId, setBranchId] = useState<string>("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginReason, setLoginReason] = useState<string | undefined>();
  const [afterLogin, setAfterLogin] = useState<"account" | "checkout" | null>(null);
  const [cartVersion, setCartVersion] = useState(0);
  const booking = useMemo<BookingApi>(
    () => ({
      loadSlots: (id, date) =>
        storeFetch<{ slots: string[] }>(slug, `/branches/${encodeURIComponent(id)}/booking-slots?date=${date}`),
      loadFloorPlan: (id, q) =>
        storeFetch<FloorPlan>(
          slug,
          `/branches/${encodeURIComponent(id)}/floor-plan?date=${q.date}&time=${encodeURIComponent(q.time)}&guests=${q.guests}`,
        ),
      submit: (id, dto) =>
        storeFetch<BookingResult>(slug, `/branches/${encodeURIComponent(id)}/bookings`, { method: "POST", body: dto }),
      guest: session ? { name: session.name, phone: session.phone } : undefined,
    }),
    [slug, session],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- signed-in shopper is restored from this phone
    setSession(readJson<ShopperSession>(sessionKey(slug)));
  }, [slug]);

  const info = useQuery({
    queryKey: ["store", slug],
    queryFn: () => storeFetch<StoreInfo>(slug, ""),
    retry: false,
  });
  // Outlet: last one used on this phone, else the first.
  useEffect(() => {
    if (!info.data || branchId) return;
    const saved = readJson<string>(branchKey(slug));
    const first = info.data.branches.find((b) => b.id === saved) ?? info.data.branches[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- picks the default outlet once the store loads
    if (first) setBranchId(first.id);
  }, [info.data, branchId, slug]);
  const menu = useQuery({
    queryKey: ["store-menu", slug, branchId],
    queryFn: () => storeFetch<StoreMenu>(slug, `/branches/${branchId}/menu`),
    enabled: !!branchId,
  });

  const signIn = useCallback(
    (s: ShopperSession) => {
      writeJson(sessionKey(slug), s);
      setSession(s);
      setLoginOpen(false);
      toast.success(`Welcome, ${s.name.split(" ")[0]}!`);
      if (afterLogin === "account") setAccountOpen(true);
      setAfterLogin(null);
    },
    [slug, afterLogin],
  );
  const signOut = () => {
    writeJson(sessionKey(slug), null);
    setSession(null);
    setAccountOpen(false);
    qc.removeQueries({ queryKey: ["store-me", slug] });
  };

  if (info.isLoading) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (info.error || !info.data) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
        <Store className="h-12 w-12 text-muted-foreground" strokeWidth={1.25} />
        <h1 className="text-xl font-semibold">{info.error instanceof ApiError ? info.error.message : "Store not found"}</h1>
        <p className="text-sm text-muted-foreground">Check the link, or contact the restaurant.</p>
      </div>
    );
  }
  const store = info.data;
  if (store.branches.length === 0) {
    return <div className="flex min-h-dvh items-center justify-center p-6 text-center">{store.restaurant.name} is not taking online orders right now.</div>;
  }
  const branch = store.branches.find((b) => b.id === branchId) ?? store.branches[0];

  return (
    <StoreApp
      key={cartVersion}
      info={store}
      menu={menu.data}
      menuLoading={menu.isLoading}
      slug={slug}
      branchId={branch.id}
      onBranchChange={(id) => {
        setBranchId(id);
        writeJson(branchKey(slug), id);
      }}
      signedInName={session?.name}
      booking={booking}
      onOpenAccount={() => {
        if (session) setAccountOpen(true);
        else {
          setLoginReason(undefined);
          setAfterLogin("account");
          setLoginOpen(true);
        }
      }}
      renderCheckout={({ cart, subtotal, clearCart, close }) => (
        <StoreCheckout
          slug={slug}
          branch={branch}
          cart={cart}
          subtotal={subtotal}
          session={session}
          onClose={close}
          onNeedLogin={() => {
            setLoginReason("Sign in with your mobile number to place your order.");
            setLoginOpen(true);
          }}
          onPlaced={clearCart}
        />
      )}
      extra={
        <>
          <StoreLogin slug={slug} open={loginOpen} onClose={() => setLoginOpen(false)} onSignedIn={signIn} reason={loginReason} />
          {session && (
            <StoreAccount
              slug={slug}
              branchId={branch.id}
              session={session}
              open={accountOpen}
              onClose={() => setAccountOpen(false)}
              onSignOut={signOut}
              onReorder={(items) => {
                const all = (menu.data?.categories ?? []).flatMap((c) => c.items);
                let cart = readJson<StoreCartLine[]>(cartKey(slug, branch.id)) ?? [];
                let skipped = 0;
                for (const it of items) {
                  const m = all.find((x) => x.id === it.menuItemId);
                  if (!m || m.modifierGroups.length || m.halfPrice || m.variants?.length) {
                    skipped++;
                    continue;
                  }
                  cart = addToCart(cart, { menuItemId: m.id, name: m.name, label: "", unitPrice: Number(m.price), modifierIds: [] }, it.quantity);
                }
                writeJson(cartKey(slug, branch.id), cart);
                setAccountOpen(false);
                setCartVersion((v) => v + 1);
                toast.success(skipped ? `Added to cart (${skipped} item${skipped > 1 ? "s" : ""} need options — add them from the menu)` : "Added to cart");
              }}
            />
          )}
        </>
      }
    />
  );
}
