"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Printer, Store } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { SchedulesPanel } from "@/components/reports/schedules-panel";
import { ReportChart } from "@/components/reports/report-chart";

interface CatalogEntry {
  key: string;
  title: string;
  group: string;
}
interface ReportResult {
  key: string;
  title: string;
  columns: string[];
  rows: (string | number | null)[][];
}

// The device's own calendar day (toISOString is UTC: in India it says
// "yesterday" until 05:30, hiding today's sales from the default range).
const iso = (d: Date) => d.toLocaleDateString("en-CA");

/** Quick ranges; the date boxes stay for any custom period. */
const PRESETS: { id: string; label: string; range: () => { from: string; to: string } }[] = [
  { id: "today", label: "Today", range: () => ({ from: iso(new Date()), to: iso(new Date()) }) },
  {
    id: "yesterday",
    label: "Yesterday",
    range: () => {
      const d = new Date(Date.now() - 86_400_000);
      return { from: iso(d), to: iso(d) };
    },
  },
  { id: "7d", label: "Last 7 days", range: () => ({ from: iso(new Date(Date.now() - 6 * 86_400_000)), to: iso(new Date()) }) },
  { id: "30d", label: "Last 30 days", range: () => ({ from: iso(new Date(Date.now() - 29 * 86_400_000)), to: iso(new Date()) }) },
  {
    id: "month",
    label: "This month",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth(), 1)), to: iso(n) };
    },
  },
  {
    id: "lastMonth",
    label: "Last month",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), to: iso(new Date(n.getFullYear(), n.getMonth(), 0)) };
    },
  },
  {
    id: "3m",
    label: "Last 3 months",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth() - 2, 1)), to: iso(n) };
    },
  },
  {
    id: "12m",
    label: "Last 12 months",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth() - 11, 1)), to: iso(n) };
    },
  },
];

export default function ReportsPage() {
  const { branchId } = useBranch();
  const { data: me } = useCurrentUser();
  const canExport = hasPermission(me?.user, "data.export");
  const [key, setKeyRaw] = useState("sales-daily");
  const [range, setRange] = useState(() => PRESETS.find((p) => p.id === "30d")!.range());
  const preset = PRESETS.find((p) => {
    const r = p.range();
    return r.from === range.from && r.to === range.to;
  })?.id;
  // Monthly sales over a few weeks is a row or two: open it on the last 12 months.
  const setKey = (k: string) => {
    setKeyRaw(k);
    if (k === "sales-monthly" && Date.parse(range.to) - Date.parse(range.from) < 60 * 86_400_000) {
      setRange(PRESETS.find((p) => p.id === "12m")!.range());
    }
  };

  const { data: catalog } = useQuery({
    queryKey: ["reports", "catalog"],
    queryFn: () => api.get<CatalogEntry[]>("/reports"),
  });
  const qs = `branchId=${branchId}&from=${range.from}&to=${range.to}`;
  const { data, isLoading, error } = useQuery({
    queryKey: ["reports", key, branchId, range.from, range.to],
    queryFn: () => api.get<ReportResult>(`/reports/${key}?${qs}`),
    enabled: !!branchId && range.from <= range.to,
    retry: false,
  });

  const groups = [...new Set(catalog?.map((c) => c.group))];

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px]">Reports</h1>
        <p className="text-sm text-muted-foreground">Filter by date, print, export to Excel, PDF or CSV, or email on a schedule</p>
        <Link href="/reports/food-apps" className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <Store className="h-4 w-4" /> Food app payouts: commission, expected vs received, adjustments
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr] print:block">
        {/* Phones / tablets: one compact picker instead of a 20-item list
            that pushes the report itself below the fold. */}
        <label className="flex flex-col gap-1.5 lg:hidden print:hidden">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Report</span>
          <select
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
          >
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {catalog
                  ?.filter((c) => c.group === g)
                  .map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>

        <nav className="hidden flex-col gap-4 lg:flex print:hidden" aria-label="Reports">
          {groups.map((g) => (
            <div key={g} className="flex flex-col gap-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{g}</p>
              {catalog
                ?.filter((c) => c.group === g)
                .map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setKey(c.key)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-left text-sm transition-colors",
                      key === c.key ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary",
                    )}
                  >
                    {c.title}
                  </button>
                ))}
            </div>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap gap-1.5 print:hidden" role="group" aria-label="Period">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={preset === p.id}
                onClick={() => setRange(p.range())}
                className={cn(
                  "h-8 rounded-full border px-3 text-xs font-medium transition-colors",
                  preset === p.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={!preset}
              onClick={() => {
                const el = document.getElementById("report-from") as HTMLInputElement | null;
                el?.focus();
                try {
                  el?.showPicker?.();
                } catch {
                  /* some browsers only focus the box */
                }
              }}
              className={cn(
                "h-8 rounded-full border px-3 text-xs font-medium transition-colors",
                preset ? "border-dashed border-border text-muted-foreground hover:bg-secondary" : "border-primary bg-primary text-primary-foreground",
              )}
            >
              Custom
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Input id="report-from" type="date" className="w-[calc(50%-0.25rem)] sm:w-40" aria-label="From" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <Input type="date" className="w-[calc(50%-0.25rem)] sm:w-40" aria-label="To" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
            {canExport &&
              (["xlsx", "pdf", "csv"] as const).map((f) => (
                <a
                  key={f}
                  href={`/api/v1/reports/${key}/export?${qs}&format=${f}`}
                  className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-sm hover:bg-secondary"
                >
                  <Download className="mr-2 h-4 w-4" /> {f === "xlsx" ? "Excel" : f.toUpperCase()}
                </a>
              ))}
          </div>

          <Card className="p-4 print:border-0 print:p-0 print:shadow-none">
            <h2 className="mb-3 text-lg font-semibold text-foreground">{data?.title ?? catalog?.find((c) => c.key === key)?.title}</h2>
            <p className="mb-3 hidden text-xs text-muted-foreground print:block">
              {range.from} to {range.to}
            </p>
            {isLoading ? (
              <Skeleton className="h-32" />
            ) : error ? (
              <p className="text-sm text-destructive">{error instanceof ApiError ? error.message : "Could not load report"}</p>
            ) : data && data.rows.length > 0 ? (
              <>
              <ReportChart reportKey={key} columns={data.columns} rows={data.rows} />
              {key === "sales-daily" && (
                <p className="mb-2 text-xs text-muted-foreground print:hidden">
                  Tap a date to see its bills one by one, or open{" "}
                  <button type="button" className="font-medium text-primary hover:underline" onClick={() => setKey("sales-orders")}>
                    Order-wise sales
                  </button>{" "}
                  for this whole period.
                </p>
              )}
              {key === "sales-orders" && (
                <p className="mb-2 text-xs text-muted-foreground print:hidden">
                  Every paid bill, in the order it was settled.{" "}
                  <button type="button" className="font-medium text-primary hover:underline" onClick={() => setKey("sales-daily")}>
                    Back to day totals
                  </button>
                </p>
              )}
              <div className="-mx-4 overflow-x-auto px-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    {data.columns.map((c) => (
                      <th key={c} className="py-1 pr-4 font-medium whitespace-nowrap">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r, i) => (
                    <tr key={i} className="border-t border-border">
                      {r.map((cell, j) => (
                        <td key={j} className={cn("py-1.5 pr-4 tabular-nums whitespace-nowrap", r[0] === "Total" && "font-semibold")}>
                          {/* Daily sales: a date opens that day's bills. */}
                          {key === "sales-daily" && j === 0 && typeof cell === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cell) ? (
                            <button
                              type="button"
                              className="font-medium text-primary underline-offset-2 hover:underline print:text-foreground"
                              title={`See the bills of ${cell}`}
                              onClick={() => {
                                setKeyRaw("sales-orders");
                                setRange({ from: cell, to: cell });
                              }}
                            >
                              {cell}
                            </button>
                          ) : (
                            (cell ?? "—")
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              </>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">No data for this period.</p>
            )}
          </Card>

          {canExport && (
            <div className="print:hidden">
            <SchedulesPanel
              branchId={branchId}
              reportKey={key}
              titles={Object.fromEntries((catalog ?? []).map((c) => [c.key, c.title]))}
            />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
