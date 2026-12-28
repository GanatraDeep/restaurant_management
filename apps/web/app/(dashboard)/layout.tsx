"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { SubscriptionGate } from "@/components/billing/subscription-gate";
import { AppShell } from "@/components/layout/app-shell";
import { useCurrentUser } from "@/hooks/use-auth";
import { BranchProvider, useBranch } from "@/hooks/use-branch";
import { useKotAutoPrint } from "@/hooks/use-kot-auto-print";
import { BillApprovalGate } from "@/components/orders/bill-approval-gate";
import { WhatsNewPopup } from "@/components/updates/whats-new-popup";
import { useRealtime } from "@/hooks/use-realtime";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { canOpen, firstAllowedHref } from "@/lib/route-access";

// Subscribes every route in this layout group to realtime push (order/KOT/
// table updates) instead of only the one page (KDS) that happened to call
// useRealtime itself — the Dashboard summary page had NO push subscription
// at all and relied solely on its own 15s/60s polling (see use-dashboard.ts),
// so a payment completed at one terminal took up to 15s to show up on a
// manager's dashboard tab elsewhere, or never did if that tab predates the
// poll window. Rendered as a child of BranchProvider (not the layout
// component itself) since useBranch() needs to run below the provider.
function RealtimeBridge() {
  const { branchId } = useBranch();
  useRealtime(branchId);
  // KOT auto-print, if this device has it switched on (any page, not just KDS).
  useKotAutoPrint(branchId);
  return null;
}

export default function DashboardGroupLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data, isLoading, isError } = useCurrentUser();
  const permissions = data?.user.permissions;
  const allowed = !permissions || canOpen(pathname ?? "", permissions, NAV_ITEMS);
  // A platform-team account (admin with no restaurant permissions) lands on the admin console.
  const fallback =
    data?.user.isSuperAdmin && permissions?.length === 0
      ? "/admin"
      : permissions
        ? firstAllowedHref(permissions, NAV_ITEMS)
        : undefined;

  useEffect(() => {
    if (!isLoading && isError) {
      router.replace("/login");
    }
  }, [isLoading, isError, router]);

  // Direct URL to a page the role may not use (e.g. a waiter opening /dashboard
  // after login): send them to their first permitted screen.
  useEffect(() => {
    if (!allowed && fallback && fallback !== pathname) router.replace(fallback);
  }, [allowed, fallback, pathname, router]);

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-background" />;
  }

  if (isError || !data) {
    return null;
  }

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center text-sm text-muted-foreground">
        {fallback ? "Redirecting…" : "Your role has no access to this page. Ask an administrator."}
      </div>
    );
  }

  return (
    <BranchProvider>
      <RealtimeBridge />
      <AppShell user={data.user}>{children}</AppShell>
      <SubscriptionGate user={data.user} />
      <BillApprovalGate />
      <WhatsNewPopup />
    </BranchProvider>
  );
}
