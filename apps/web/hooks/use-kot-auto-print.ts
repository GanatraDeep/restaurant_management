"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { androidApp, desktopAppVersion, openClaimedTicketPrint, openCounterPrint, openReceiptPrint, type BillQuery } from "@/lib/print";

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

// Each device has its own id, so the server can hand auto-print jobs to one
// device only (see AutoPrintDevices on the server).
const DEVICE_KEY = "fcartel:device-id";
export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

/** "Desktop app 1.3.0", "Chrome on Android"… shown in the auto-print status. */
function deviceLabel(): string {
  const app = desktopAppVersion();
  if (androidApp()) return "Android app";
  if (app !== null) return `Desktop app${app ? ` ${app}` : ""}`;
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "Linux";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${browser} on ${os}`;
}

function pollerQuery(): string {
  const id = deviceId();
  if (!id) return "";
  const app = desktopAppVersion() !== null;
  return `&device=${encodeURIComponent(id)}&label=${encodeURIComponent(deviceLabel())}${app ? "&app=1" : ""}`;
}

/** A job is tried at most this often before it is left for a manual print. */
const MAX_TRIES = 3;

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
  // Attempts per job: a print the printer didn't take goes back in the queue
  // and is tried again, up to MAX_TRIES.
  const tries = useRef(new Map<string, number>());
  const tryOnce = (id: string) => {
    const n = tries.current.get(id) ?? 0;
    if (n >= MAX_TRIES) return false;
    tries.current.set(id, n + 1);
    return true;
  };

  const { data, dataUpdatedAt: t1 } = useQuery({
    // Under "kds" so realtime ticket events refresh it straight away.
    queryKey: ["kds", "auto-print", branchId, since],
    queryFn: () => api.get<{ id: string; printerName?: string | null }[]>(`/kds/auto-print/pending?branchId=${branchId}&since=${encodeURIComponent(since!)}${pollerQuery()}`),
    enabled: !!branchId && !!since && allowed,
    refetchInterval: 8000,
  });
  // Counter items (water, soft drinks) of those orders: a counter slip on the
  // counter printer. The slip page claims them, so only one device prints.
  const { data: counter, dataUpdatedAt: t2 } = useQuery({
    queryKey: ["kds", "auto-print-counter", branchId, since],
    queryFn: () =>
      api.get<{ orderId: string }[]>(`/kds/auto-print/pending-counter?branchId=${branchId}&since=${encodeURIComponent(since!)}${pollerQuery()}`),
    enabled: !!branchId && !!since && allowed,
    refetchInterval: 8000,
  });

  // Bills asked for on a phone / tablet. Only requests made since this device
  // switched auto-print on, and only recent ones: never a backlog of old bills.
  const { data: bills, dataUpdatedAt: t3 } = useQuery({
    queryKey: ["kds", "auto-print-bills", branchId, since],
    queryFn: () =>
      api.get<{ id: string; orderId: string; adjustments: BillQuery | null }[]>(
        `/kds/auto-print/pending-bills?branchId=${branchId}&since=${encodeURIComponent(since!)}${pollerQuery()}`,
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
        for (const t of tickets ?? []) {
          if (!tryOnce(`kot:${t.id}`)) continue;
          let claimed = false;
          try {
            claimed = (await api.post<{ claimed: boolean }>(`/kds/auto-print/${t.id}/claim?branchId=${b}`)).claimed;
          } catch {
            // Network blip: nothing was claimed, the next poll tries again.
            continue;
          }
          if (!claimed) continue; // another device has it
          const ok = await openClaimedTicketPrint(t.id, b, t.printerName).catch(() => false);
          // The printer didn't take it: back in the queue for the next poll.
          if (!ok) await api.post(`/kds/auto-print/${t.id}/release?branchId=${b}`).catch(() => undefined);
        }
        for (const o of slips ?? []) {
          if (!tryOnce(`counter:${o.orderId}`)) continue;
          // The slip page claims its items, so a slip printed already is skipped.
          const ok = await openCounterPrint(o.orderId, b, { onlyNew: true }).catch(() => false);
          if (ok) tries.current.delete(`counter:${o.orderId}`); // later rounds of the same order
          else await api.post(`/kds/auto-print/counter/${o.orderId}/release?branchId=${b}`).catch(() => undefined);
        }
        for (const x of (billList ?? []).filter((y) => !tries.current.has(`bill:${y.id}`))) {
          tries.current.set(`bill:${x.id}`, 1);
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

  // Every poll, not only when the lists change: a job handed back after a
  // failed print comes back in an identical list, and must be tried again.
  useEffect(() => {
    latest.current = { data, counter, bills, branchId };
    if (!branchId || !(data?.length || counter?.length || bills?.length)) return;
    void run();
  }, [data, counter, bills, branchId, run, t1, t2, t3]);
}

export interface AutoPrintStatus {
  printerOnline: boolean;
  lastSeenAt: string | null;
  /** Devices with auto-print on now; `printing` is the one that gets the jobs. */
  devices?: { id: string; label: string; app: boolean; printing: boolean }[];
}

/**
 * With auto-print on here: is this device the one printing, or on standby
 * because another device (e.g. the desktop app on the PC) prints?
 */
export function useAutoPrintRole(branchId: string | null) {
  const { enabled } = useKotAutoPrintSetting(branchId);
  const { data } = useAutoPrintStatus(branchId);
  const [me] = useState(() => (typeof window === "undefined" ? "" : deviceId()));
  if (!enabled || !data?.devices?.length) return { standbyFor: null as string | null, others: [] as string[] };
  const printing = data.devices.find((d) => d.printing);
  const others = data.devices.filter((d) => d.id !== me).map((d) => d.label);
  return { standbyFor: printing && printing.id !== me ? printing.label : null, others };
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
      api.get<AutoPrintStatus>(`/kds/auto-print/status?branchId=${branchId}`),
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
