"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Why a guest can or can't take a table for their slot and party size. */
export type FloorTableState = "ok" | "taken" | "small" | "large";

export interface FloorTable {
  id: string;
  label: string;
  capacity: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  shape: string;
  state: FloorTableState;
}

export interface FloorPlan {
  floors: {
    id: string;
    name: string;
    width: number;
    height: number;
    tables: FloorTable[];
  }[];
}

const STATE_TEXT: Record<Exclude<FloorTableState, "ok">, string> = {
  taken: "booked",
  small: "too small",
  large: "for bigger groups",
};

/**
 * The outlet's floor plan, scaled to fit: free tables that suit the party are
 * tappable, the rest are greyed out. A list of the free tables sits below it
 * for small screens and screen readers.
 */
export function FloorPicker({
  plan,
  value,
  onChange,
}: {
  plan: FloorPlan;
  value: string | null;
  onChange: (tableId: string | null) => void;
}) {
  const [floorId, setFloorId] = useState<string | null>(null);
  const floor =
    plan.floors.find((f) => f.id === floorId) ??
    plan.floors.find((f) => f.tables.some((t) => t.id === value)) ??
    plan.floors[0];
  if (!floor) return null;

  // Text stays readable however wide the plan is drawn.
  const font = Math.max(13, Math.max(floor.width, floor.height * 1.4) / 26);
  const free = floor.tables.filter((t) => t.state === "ok");

  return (
    <div className="flex flex-col gap-2">
      {plan.floors.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
          {plan.floors.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFloorId(f.id)}
              aria-pressed={f.id === floor.id}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold",
                f.id === floor.id
                  ? "border-[var(--sf-text)] bg-[var(--sf-text)] text-[var(--sf-bg)]"
                  : "border-[var(--sf-border)]",
              )}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-[var(--sf-radius)] border border-[var(--sf-border)] bg-[var(--sf-soft)] p-2">
        <svg
          viewBox={`0 0 ${floor.width} ${floor.height}`}
          className="mx-auto block max-h-80 w-full"
          role="group"
          aria-label={`${floor.name} floor plan`}
        >
          {floor.tables.map((t) => {
            const on = t.id === value;
            const ok = t.state === "ok";
            const cx = t.x + t.w / 2;
            const cy = t.y + t.h / 2;
            const fill = on
              ? "var(--sf-primary)"
              : ok
                ? "var(--sf-surface)"
                : "transparent";
            const stroke = on
              ? "var(--sf-primary)"
              : ok
                ? "var(--sf-text)"
                : "var(--sf-muted)";
            const text = on
              ? "var(--sf-on-primary)"
              : ok
                ? "var(--sf-text)"
                : "var(--sf-muted)";
            const roomy = t.h >= font * 2.6 && t.w >= font * 2;
            return (
              <g
                key={t.id}
                onClick={ok ? () => onChange(on ? null : t.id) : undefined}
                style={{
                  cursor: ok ? "pointer" : "default",
                  opacity: ok || on ? 1 : 0.55,
                }}
              >
                <title>
                  {`Table ${t.label} · ${t.capacity} seats${ok ? "" : ` · ${STATE_TEXT[t.state as Exclude<FloorTableState, "ok">]}`}`}
                </title>
                <g
                  transform={
                    t.rotation ? `rotate(${t.rotation} ${cx} ${cy})` : undefined
                  }
                >
                  {t.shape === "round" ? (
                    <ellipse
                      cx={cx}
                      cy={cy}
                      rx={t.w / 2 - 1}
                      ry={t.h / 2 - 1}
                      style={{ fill, stroke }}
                      strokeWidth={2}
                      strokeDasharray={ok || on ? undefined : "6 5"}
                    />
                  ) : (
                    <rect
                      x={t.x + 1}
                      y={t.y + 1}
                      width={t.w - 2}
                      height={t.h - 2}
                      rx={Math.min(t.w, t.h) * 0.14}
                      style={{ fill, stroke }}
                      strokeWidth={2}
                      strokeDasharray={ok || on ? undefined : "6 5"}
                    />
                  )}
                </g>
                <text
                  x={cx}
                  y={roomy ? cy - font * 0.15 : cy}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  style={{ fill: text, fontSize: font, fontWeight: 700 }}
                >
                  {t.label}
                </text>
                {roomy && (
                  <text
                    x={cx}
                    y={cy + font * 0.95}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    style={{ fill: text, fontSize: font * 0.75 }}
                  >
                    {t.capacity} seats
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--sf-muted)]">
        <Legend className="border-[var(--sf-text)] bg-[var(--sf-surface)]">
          Free
        </Legend>
        <Legend className="border-[var(--sf-primary)] bg-[var(--sf-primary)]">
          Your pick
        </Legend>
        <Legend className="border-dashed border-[var(--sf-muted)] opacity-60">
          Not available
        </Legend>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={value === null}
          className={cn(
            "rounded-[calc(var(--sf-radius)*.7)] border px-3 py-1.5 text-sm font-medium",
            value === null
              ? "border-[var(--sf-primary)] bg-[var(--sf-primary)] text-[var(--sf-on-primary)]"
              : "border-[var(--sf-border)] bg-[var(--sf-surface)]",
          )}
        >
          Any table
        </button>
        {free.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-pressed={value === t.id}
            className={cn(
              "rounded-[calc(var(--sf-radius)*.7)] border px-3 py-1.5 text-sm font-medium",
              value === t.id
                ? "border-[var(--sf-primary)] bg-[var(--sf-primary)] text-[var(--sf-on-primary)]"
                : "border-[var(--sf-border)] bg-[var(--sf-surface)]",
            )}
          >
            {t.label} · {t.capacity}
          </button>
        ))}
      </div>
      {free.length === 0 && (
        <p className="text-xs text-[var(--sf-muted)]">
          No table on {floor.name} suits your party at this time
          {plan.floors.length > 1 ? " — try another floor, or" : " —"} leave it
          to the restaurant.
        </p>
      )}
    </div>
  );
}

function Legend({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("h-3 w-3 rounded-[3px] border-2", className)} />
      {children}
    </span>
  );
}

/** A small sample floor, for template demos with no server. */
export function demoFloorPlan(guests: number): FloorPlan {
  const seats = [2, 2, 4, 4, 6, 4, 2, 8];
  const taken = new Set([1, 5]);
  const fit = (c: number): FloorTableState =>
    c < guests ? "small" : c > guests * 2 && c - guests > 2 ? "large" : "ok";
  return {
    floors: [
      {
        id: "demo-floor",
        name: "Main hall",
        width: 456,
        height: 300,
        tables: seats.map((capacity, i) => {
          const col = i % 4;
          const row = Math.floor(i / 4);
          const big = capacity >= 6;
          return {
            id: `demo-t${i + 1}`,
            label: `T${i + 1}`,
            capacity,
            x: 12 + col * 112,
            y: 12 + row * 150,
            w: big ? 96 : 80,
            h: big ? 120 : 80,
            rotation: 0,
            shape: capacity === 2 ? "round" : "square",
            state: taken.has(i) ? "taken" : fit(capacity),
          };
        }),
      },
    ],
  };
}
