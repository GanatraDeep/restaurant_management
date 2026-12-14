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

  useEffect(() => {
    if (!branchId || !bills?.length || busy.current) return;
    const queue = bills.filter((b) => !tried.current.has(b.id));
    if (!queue.length) return;
    busy.current = true;
    void (async () => {
      for (const b of queue) {
        tried.current.add(b.id);
        try {
          const { claimed } = await api.post<{ claimed: boolean }>(`/kds/auto-print/bills/${b.id}/claim?branchId=${branchId}`);
          if (claimed) openReceiptPrint(b.orderId, branchId, b.adjustments ?? {});
        } catch {
          // Left for a manual Print bill.
        }
      }
      busy.current = false;
    })();
  }, [bills, branchId]);

  useEffect(() => {
    if (!branchId || !counter?.length || busy.current) return;
    busy.current = true;
    void (async () => {
      for (const o of counter) {
        try {
          await openCounterPrint(o.orderId, branchId, { onlyNew: true });
        } catch {
          // Left for a manual Print KOT.
        }
      }
      busy.current = false;
    })();
  }, [counter, branchId]);

  useEffect(() => {
    if (!branchId || !data?.length || busy.current) return;
    const queue = data.filter((t) => !tried.current.has(t.id));
    if (!queue.length) return;
    busy.current = true;
    void (async () => {
      for (const t of queue) {
        tried.current.add(t.id);
        try {
          const { claimed } = await api.post<{ claimed: boolean }>(`/kds/auto-print/${t.id}/claim?branchId=${branchId}`);
          if (claimed) await openClaimedTicketPrint(t.id, branchId, t.printerName);
        } catch {
          // Leave it for a manual print; don't retry in a loop.
        }
      }
      busy.current = false;
    })();
  }, [data, branchId]);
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
