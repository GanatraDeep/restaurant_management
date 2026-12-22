"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { openClaimedTicketPrint, openCounterPrint, openReceiptPrint, type BillQuery } from "@/lib/print";

// Auto-printing KOTs is a choice for this device (the one with the printer),
// remembered in this browser per branch. `since` is when it was switched on,
// so turning it on never prints the tickets already in the kitchen.
const key = (branchId: string) => `fcartel:kot-autoprint:${branchId}`;

function read(branchId: string | null): string | null {
  if (!branchId) return null;
  try {
    return localStorage.getItem(key(branchId));
  } catch {
    return null;
  }
}

/** The per-device switch, for the Kitchen Display and Settings. */
export function useKotAutoPrintSetting(branchId: string | null) {
  const [since, setSince] = useState<string | null>(null);
  useEffect(() => {
    // localStorage only exists after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSince(read(branchId));
    const onChange = () => setSince(read(branchId));
    window.addEventListener("fcartel:kot-autoprint", onChange);
    return () => window.removeEventListener("fcartel:kot-autoprint", onChange);
  }, [branchId]);

  const setEnabled = useCallback(
    (on: boolean) => {
      if (!branchId) return;
      try {
        if (on) localStorage.setItem(key(branchId), new Date().toISOString());
        else localStorage.removeItem(key(branchId));
      } catch {
        // Storage blocked: nothing to remember it with.
      }
      window.dispatchEvent(new Event("fcartel:kot-autoprint"));
    },
    [branchId],
  );

  return { enabled: !!since, since, setEnabled };
}

/**
 * Runs on every dashboard page: while this device has auto-print on, each
 * newly accepted kitchen ticket is printed here once. The server hands each
 * ticket to one device only, so two screens with it on never both print.
 */
export function useKotAutoPrint(branchId: string | null) {
  const { since } = useKotAutoPrintSetting(branchId);
  const { data: me } = useCurrentUser();
  const allowed = hasPermission(me?.user, "orders.accept");
  const busy = useRef(false);
  const tried = useRef(new Set<string>());

  const { data } = useQuery({
    // Under "kds" so realtime ticket events refresh it straight away.
    queryKey: ["kds", "auto-print", branchId, since],
    queryFn: () => api.get<{ id: string; printerName?: string | null }[]>(`/kds/auto-print/pending?branchId=${branchId}&since=${encodeURIComponent(since!)}`),
    enabled: !!branchId && !!since && allowed,
    refetchInterval: 8000,
  });
  // Counter items (water, soft drinks) of those orders: a counter slip on the
  // counter printer. The slip page claims them, so only one device prints.
  const { data: counter } = useQuery({
    queryKey: ["kds", "auto-print-counter", branchId, since],
    queryFn: () =>
      api.get<{ orderId: string }[]>(`/kds/auto-print/pending-counter?branchId=${branchId}&since=${encodeURIComponent(since!)}`),
    enabled: !!branchId && !!since && allowed,
    refetchInterval: 8000,
  });

  // Bills asked for on a phone / tablet. Only requests made since this device
  // switched auto-print on, and only recent ones: never a backlog of old bills.
  const { data: bills } = useQuery({
    queryKey: ["kds", "auto-print-bills", branchId, since],
    queryFn: () =>
      api.get<{ id: string; orderId: string; adjustments: BillQuery | null }[]>(
        `/kds/auto-print/pending-bills?branchId=${branchId}&since=${encodeURIComponent(since!)}`,
      ),
    enabled: !!branchId && !!since && allowed,
    refetchInterval: 8000,
  });

  // One print loop for kitchen tickets, counter slips and bills. They used
  // to be three loops sharing one "busy" flag: a list that arrived while
  // another was printing was skipped, and since the next poll returned the
  // same list nothing retried it, so the second printer often got nothing
  // (or only once the next order came in). Now a list that arrives while
  // printing is picked up as soon as the current job is done.
  const latest = useRef({ data, counter, bills, branchId });
  const again = useRef(false);

  const run = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      do {
        again.current = false;
        const { data: tickets, counter: slips, bills: billList, branchId: b } = latest.current;
        if (!b) break;
        // Kitchen first, then the counter slip of the same orders, then bills.
        for (const t of (tickets ?? []).filter((x) => !tried.current.has(x.id))) {
          tried.current.add(t.id);
          try {
            const { claimed } = await api.post<{ claimed: boolean }>(`/kds/auto-print/${t.id}/claim?branchId=${b}`);
            if (claimed) await openClaimedTicketPrint(t.id, b, t.printerName);
          } catch {
            // Leave it for a manual print; don't retry in a loop.
          }
        }
        for (const o of slips ?? []) {
          try {
            // The slip page claims its items, so a slip printed already is skipped.
            await openCounterPrint(o.orderId, b, { onlyNew: true });
          } catch {
            // Left for a manual Print KOT.
          }
        }
        for (const x of (billList ?? []).filter((y) => !tried.current.has(y.id))) {
          tried.current.add(x.id);
          try {
            const { claimed } = await api.post<{ claimed: boolean }>(`/kds/auto-print/bills/${x.id}/claim?branchId=${b}`);
            if (claimed) await openReceiptPrint(x.orderId, b, x.adjustments ?? {});
          } catch {
            // Left for a manual Print bill.
          }
        }
      } while (again.current);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    latest.current = { data, counter, bills, branchId };
    if (!branchId || !(data?.length || counter?.length || bills?.length)) return;
    void run();
  }, [data, counter, bills, branchId, run]);
}

/**
 * Is a device with auto-print on (the PC the KOT printer is plugged into)
 * online for this branch? Phones and tablets then send orders without
 * printing on themselves, and that PC prints the KOT.
 */
export function useAutoPrintStatus(branchId: string | null) {
  const { data: me } = useCurrentUser();
  return useQuery({
    queryKey: ["kds", "auto-print-status", branchId],
    queryFn: () =>
      api.get<{ printerOnline: boolean; lastSeenAt: string | null }>(`/kds/auto-print/status?branchId=${branchId}`),
    enabled: !!branchId && hasPermission(me?.user, "orders.create"),
    refetchInterval: 15_000,
  });
}

/**
 * Print a bill / receipt. On a phone or tablet, while the auto-print PC is
 * online, the bill is sent there (the counter printer) instead of printing
 * on this device; if it can't be queued it prints here as before.
 */
export function useBillPrint(branchId: string | null) {
  const { enabled: here } = useKotAutoPrintSetting(branchId);
  const { data: status } = useAutoPrintStatus(branchId);
  const toPc = !here && !!status?.printerOnline;
  return useCallback(
    async (orderId: string, adj: BillQuery = {}) => {
      if (!branchId) return;
      if (toPc) {
        const adjustments = Object.fromEntries(Object.entries(adj).filter(([, v]) => v !== undefined && v !== ""));
        try {
          const r = await api.post<{ queued: boolean }>(`/kds/auto-print/bill-request?branchId=${branchId}`, {
            orderId,
            adjustments,
          });
          if (r.queued) {
            toast.success("Bill sent to the counter PC printer");
            return;
          }
        } catch {
          // Couldn't queue it: print here instead.
        }
      }
      openReceiptPrint(orderId, branchId, adj);
    },
    [branchId, toPc],
  );
}
