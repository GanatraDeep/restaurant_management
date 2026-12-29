/**
 * Which device prints, when several have auto-print on for one branch.
 *
 * Each device polls with its own id. Jobs (KOTs, counter slips, bills) are
 * handed to ONE device only: otherwise a kitchen tablet or a phone with the
 * switch on could take the counter slip while the PC took the KOT, and the
 * slip "printed" on a device with no printer — nothing in the printer's queue.
 * The desktop app (it has the printers) wins; then the device that switched
 * auto-print on first. A device silent for `onlineMs` no longer counts, so
 * the next one takes over if the PC goes off.
 */
export interface AutoPrintDevice {
  id: string;
  label: string;
  /** Running in the desktop app (prints silently to named printers). */
  app: boolean;
  /** When this device switched auto-print on (ms). */
  since: number;
  /** Last poll (ms). */
  seen: number;
}

export class AutoPrintDevices {
  private readonly byBranch = new Map<string, Map<string, AutoPrintDevice>>();

  constructor(private readonly onlineMs: number) {}

  note(branchId: string, d: Omit<AutoPrintDevice, 'seen'>, now = Date.now()) {
    let m = this.byBranch.get(branchId);
    if (!m)
      this.byBranch.set(branchId, (m = new Map<string, AutoPrintDevice>()));
    m.set(d.id, { ...d, seen: now });
    // Forget devices gone for a long time.
    for (const [id, x] of m)
      if (now - x.seen > 10 * this.onlineMs) m.delete(id);
  }

  /** Online devices, the printing one first. */
  online(branchId: string, now = Date.now()): AutoPrintDevice[] {
    const m = this.byBranch.get(branchId);
    if (!m) return [];
    return [...m.values()]
      .filter((d) => now - d.seen < this.onlineMs)
      .sort(
        (a, b) =>
          Number(b.app) - Number(a.app) ||
          a.since - b.since ||
          a.id.localeCompare(b.id),
      );
  }

  /**
   * May this device print auto-print jobs? A poll without a device id (a
   * page loaded before this update) prints as before.
   */
  isPrinter(branchId: string, deviceId: string | undefined, now = Date.now()) {
    if (!deviceId) return true;
    const first = this.online(branchId, now)[0];
    return !first || first.id === deviceId;
  }
}
