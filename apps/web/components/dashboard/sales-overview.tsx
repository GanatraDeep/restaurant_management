"use client";

import { CalendarDays, IndianRupee } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ORDER_TYPE_LABEL } from "@/components/orders/channel-badges";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type DashboardSales,
  type SalesPeriod,
  useDashboardSales,
} from "@/hooks/use-dashboard";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "thisMonth", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "custom", label: "Custom" },
] as const;
type PresetValue = (typeof PRESETS)[number]["value"];

// Fixed order, never cycled: a method keeps its colour whatever else the
// period holds. Validated categorical palette, light and dark steps.
const METHODS: { key: string; label: string; color: string }[] = [
  { key: "CASH", label: "Cash", color: "var(--pm-1)" },
  { key: "CARD", label: "Card", color: "var(--pm-2)" },
  { key: "UPI", label: "UPI", color: "var(--pm-3)" },
  { key: "WALLET", label: "Wallet", color: "var(--pm-4)" },
  { key: "BANK_TRANSFER", label: "Bank transfer", color: "var(--pm-5)" },
  { key: "GIFT_CARD", label: "Gift card", color: "var(--pm-6)" },
  { key: "STORE_CREDIT", label: "Store credit", color: "var(--pm-7)" },
  { key: "OTHER", label: "Other", color: "var(--pm-other)" },
];
const ALWAYS = new Set(["CASH", "CARD", "UPI"]);

const STORE_KEY = "dashboard.salesPeriod";
const noop = () => () => undefined;
const AXIS = { fontSize: 11, fill: "var(--muted-foreground)" };
const TOOLTIP = {
  contentStyle: {
    background: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 12,
    color: "var(--foreground)",
  },
  labelStyle: { color: "var(--muted-foreground)" },
};

const compactMoney = (v: number) =>
  v >= 100000
    ? `₹${(v / 100000).toFixed(1)}L`
    : v >= 1000
      ? `₹${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`
      : `₹${v}`;
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
const pct = (part: number, whole: number) =>
  whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "0%";

function readStored(): PresetValue {
  try {
    const v = localStorage.getItem(STORE_KEY);
    return PRESETS.some((p) => p.value === v) && v !== "custom"
      ? (v as PresetValue)
      : "today";
  } catch {
    return "today";
  }
}

/**
 * Every rupee for the chosen period on the main screen: total, each payment
 * method, bills still due and refunds, with an hourly chart for one day (the
 * same hours as the Sales by hour report) and a daily one for longer periods.
 */
export function SalesOverview({ branchId }: { branchId: string | null }) {
  const stored = useSyncExternalStore(
    noop,
    readStored,
    () => "today" as PresetValue,
  );
  const [picked, setPicked] = useState<PresetValue | null>(null);
  const preset = picked ?? stored;
  const [custom, setCustom] = useState<{ from: string; to: string }>({
    from: "",
    to: "",
  });

  const choose = (v: PresetValue) => {
    setPicked(v);
    if (v === "custom") {
      if (!custom.from && data) setCustom({ from: data.from, to: data.to });
      return;
    }
    try {
      localStorage.setItem(STORE_KEY, v);
    } catch {
      /* private mode: just don't remember */
    }
  };

  const customReady = !!custom.from && !!custom.to && custom.from <= custom.to;
  const period: SalesPeriod =
    preset === "custom"
      ? customReady
        ? custom
        : { preset: "today" }
      : { preset };
  const { data, isLoading, isFetching } = useDashboardSales(branchId, period);

  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-6" data-sales-overview>
      <style>{`
        [data-sales-overview] { --pm-1:#257de0; --pm-2:#f47230; --pm-3:#00b894; --pm-4:#f2a600; --pm-5:#ee7fac; --pm-6:#008a17; --pm-7:#6a4ce2; --pm-other:#8a8a8a; --pm-due:#c9c9c9; --rs-1:#D13644; }
        .dark [data-sales-overview] { --pm-1:#338ced; --pm-2:#e76624; --pm-3:#00a888; --pm-4:#d28e05; --pm-5:#e24d8b; --pm-6:#0aac23; --pm-7:#9887ef; --pm-other:#9c9c9c; --pm-due:#4a4a4a; --rs-1:#E0505A; }
      `}</style>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-[18px] w-[18px] text-muted-foreground" />
          <h2 className="text-[18px] font-medium text-foreground">Sales</h2>
          {data && (
            <span className="text-sm text-muted-foreground">
              ·{" "}
              {data.from === data.to
                ? dayLabel(data.from)
                : `${dayLabel(data.from)} – ${dayLabel(data.to)}`}
            </span>
          )}
        </div>
        <div
          role="tablist"
          aria-label="Period"
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:mx-0 lg:pb-0"
        >
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              role="tab"
              aria-selected={preset === p.value}
              onClick={() => choose(p.value)}
              className={cn(
                "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap transition-colors",
                preset === p.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {p.value === "custom" && <CalendarDays className="h-3.5 w-3.5" />}
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {preset === "custom" && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            From
            <Input
              type="date"
              value={custom.from}
              max={custom.to || undefined}
              onChange={(e) =>
                setCustom((c) => ({ ...c, from: e.target.value }))
              }
              className="w-40"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            To
            <Input
              type="date"
              value={custom.to}
              min={custom.from || undefined}
              onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
              className="w-40"
            />
          </label>
          {!customReady && (
            <p className="pb-2 text-xs text-muted-foreground">
              Pick both dates to see that period.
            </p>
          )}
        </div>
      )}

      {isLoading || !data ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : (
        <div
          className={cn(
            "grid gap-6 transition-opacity lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]",
            isFetching && "opacity-70",
          )}
        >
          <MoneyBreakdown data={data} />
          <SalesChart data={data} />
        </div>
      )}
    </Card>
  );
}

function MoneyBreakdown({ data }: { data: DashboardSales }) {
  const amountOf = (m: string) =>
    data.payments.find((p) => p.method === m)?.amount ?? 0;
  const rows = METHODS.filter(
    (m) => ALWAYS.has(m.key) || amountOf(m.key) > 0,
  ).map((m) => ({
    ...m,
    amount: amountOf(m.key),
  }));
  // Anything paid with a method this screen doesn't know still counts.
  const known = new Set(METHODS.map((m) => m.key));
  const unknown = data.payments
    .filter((p) => !known.has(p.method))
    .reduce((s, p) => s + p.amount, 0);
  if (unknown > 0) {
    const other = rows.find((r) => r.key === "OTHER");
    if (other) other.amount += unknown;
    else rows.push({ ...METHODS[METHODS.length - 1], amount: unknown });
  }
  const barTotal = rows.reduce((s, r) => s + r.amount, 0) + data.due.amount;

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-muted/50 p-4">
      <div>
        <p className="text-xs font-medium text-muted-foreground">Total sales</p>
        <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums sm:text-4xl">
          {formatCurrency(data.totalSales)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {data.orders} paid order{data.orders === 1 ? "" : "s"} · Avg{" "}
          {formatCurrency(data.avgOrder)}
        </p>
      </div>

      {barTotal > 0 && (
        <div
          className="flex h-2.5 gap-[2px] overflow-hidden rounded-full"
          aria-hidden
        >
          {[
            ...rows,
            { key: "DUE", color: "var(--pm-due)", amount: data.due.amount },
          ]
            .filter((r) => r.amount > 0)
            .map((r) => (
              <span
                key={r.key}
                style={{
                  width: `${(r.amount / barTotal) * 100}%`,
                  background: r.color,
                }}
              />
            ))}
        </div>
      )}

      <ul className="flex flex-col divide-y divide-border text-sm">
        {rows.map((r) => (
          <li
            key={r.key}
            className="flex items-center justify-between gap-2 py-2"
          >
            <span className="flex items-center gap-2 text-foreground">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: r.color }}
              />
              {r.label}
            </span>
            <span className="flex items-baseline gap-2">
              <span className="font-medium text-foreground tabular-nums">
                {formatCurrency(r.amount)}
              </span>
              <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
                {pct(r.amount, data.totalSales)}
              </span>
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-2 py-2">
          <span className="flex items-center gap-2 text-foreground">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: "var(--pm-due)" }}
            />
            Due
            <span className="text-xs text-muted-foreground">
              {data.due.orders} bill{data.due.orders === 1 ? "" : "s"} not fully
              paid
            </span>
          </span>
          <span className="font-medium text-foreground tabular-nums">
            {formatCurrency(data.due.amount)}
          </span>
        </li>
        {data.refunds.amount > 0 && (
          <li className="flex items-center justify-between gap-2 py-2">
            <span className="text-foreground">
              Refunds{" "}
              <span className="text-xs text-muted-foreground">
                ({data.refunds.count})
              </span>
            </span>
            <span className="font-medium text-foreground tabular-nums">
              −{formatCurrency(data.refunds.amount)}
            </span>
          </li>
        )}
        <li className="flex items-center justify-between gap-2 py-2 text-muted-foreground">
          <span>Cancelled orders</span>
          <span className="tabular-nums">{data.cancelledOrders}</span>
        </li>
      </ul>
    </div>
  );
}

function SalesChart({ data }: { data: DashboardSales }) {
  const hourly = data.granularity === "hour";
  const points = data.series.map((p) => ({
    x: p.key,
    y: p.amount,
    n: p.orders,
  }));
  const empty = !data.series.some((p) => p.amount > 0);
  const tooltip = (
    <Tooltip
      {...TOOLTIP}
      cursor={
        hourly || points.length <= 31
          ? { fill: "var(--secondary)", opacity: 0.6 }
          : { stroke: "var(--muted-foreground)", strokeWidth: 1 }
      }
      labelFormatter={(l) => (hourly ? String(l) : dayLabel(String(l)))}
      formatter={(v: number, _n, item) => [
        `${formatCurrency(v)} · ${(item.payload as { n: number }).n} orders`,
        "Sales",
      ]}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm font-medium text-foreground">
        {hourly ? "Sales by hour" : "Sales by day"}
      </p>
      {empty ? (
        <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
          No paid orders in this period yet.
        </div>
      ) : (
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            {!hourly && points.length > 31 ? (
              <LineChart
                data={points}
                margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
              >
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="x"
                  tick={AXIS}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                  minTickGap={24}
                  tickFormatter={dayLabel}
                />
                <YAxis
                  tick={AXIS}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={compactMoney}
                />
                {tooltip}
                <Line
                  dataKey="y"
                  stroke="var(--rs-1)"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              </LineChart>
            ) : (
              <BarChart
                data={points}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="x"
                  tick={AXIS}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                  minTickGap={4}
                  tickFormatter={(l: string) =>
                    hourly ? l.slice(0, 2) : dayLabel(l)
                  }
                />
                <YAxis
                  tick={AXIS}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={compactMoney}
                />
                {tooltip}
                <Bar
                  dataKey="y"
                  fill="var(--rs-1)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {data.byType.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {data.byType.map((t) => (
            <div
              key={t.type}
              className="rounded-lg border border-border px-3 py-2"
            >
              <p className="text-xs text-muted-foreground">
                {ORDER_TYPE_LABEL[t.type] ?? t.type.replace("_", " ")}
              </p>
              <p className="font-semibold text-foreground tabular-nums">
                {formatCurrency(t.amount)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t.orders} order{t.orders === 1 ? "" : "s"}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
