import { AutoPrintDevices } from './auto-print-devices';

describe('AutoPrintDevices', () => {
  const t0 = 1_000_000;
  const dev = (id: string, app: boolean, since: number) => ({
    id,
    label: id,
    app,
    since,
  });

  it('gives jobs to one device only: the desktop app over a tablet', () => {
    const d = new AutoPrintDevices(30_000);
    d.note('b', dev('tablet', false, t0 - 5000), t0);
    d.note('b', dev('pc', true, t0 - 1000), t0);
    expect(d.isPrinter('b', 'pc', t0)).toBe(true);
    expect(d.isPrinter('b', 'tablet', t0)).toBe(false);
  });

  it('otherwise the device that switched on first', () => {
    const d = new AutoPrintDevices(30_000);
    d.note('b', dev('late', false, t0 - 1000), t0);
    d.note('b', dev('early', false, t0 - 9000), t0);
    expect(d.isPrinter('b', 'early', t0)).toBe(true);
    expect(d.isPrinter('b', 'late', t0)).toBe(false);
  });

  it('hands over when the printing device goes offline', () => {
    const d = new AutoPrintDevices(30_000);
    d.note('b', dev('pc', true, t0 - 9000), t0);
    d.note('b', dev('tablet', false, t0 - 5000), t0 + 25_000);
    expect(d.isPrinter('b', 'tablet', t0 + 25_000)).toBe(false);
    expect(d.isPrinter('b', 'tablet', t0 + 31_000)).toBe(true);
  });

  it('keeps branches apart and lets old pages (no id) print', () => {
    const d = new AutoPrintDevices(30_000);
    d.note('b1', dev('pc', true, t0), t0);
    expect(d.isPrinter('b2', 'tablet', t0)).toBe(true);
    expect(d.isPrinter('b1', undefined, t0)).toBe(true);
  });
});
