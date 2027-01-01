"use client";

import { T, tr } from "@/lib/i18n/context";

import type { DayHours, DayHoursOverride } from "@nodedr-restaurant/types";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useUpdateBranchSettings, type BranchSettings } from "@/hooks/use-settings";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DEFAULT_DAY: DayHours = { open: "11:00", close: "23:00", closed: false };

const mins = (v: string | null | undefined) => {
  if (!v) return null;
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
};

/** Closes after midnight (close earlier than open). */
const overnight = (d: DayHours) => !d.closed && d.open && d.close && mins(d.close)! < mins(d.open)!;

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function HoursFields({
  value,
  onChange,
  idPrefix,
}: {
  value: DayHours;
  onChange: (v: DayHours) => void;
  idPrefix: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Switch size="sm" checked={!value.closed} onCheckedChange={(on) => onChange({ ...value, closed: !on })} aria-label={tr("Open this day")} />
        {value.closed ? "Closed" : "Open"}
      </label>
      {!value.closed && (
        <>
          <Input
            id={`${idPrefix}-open`}
            type="time"
            aria-label={tr("Opens at")}
            className="h-9 w-[7.5rem]"
            value={value.open ?? ""}
            onChange={(e) => onChange({ ...value, open: e.target.value || null })}
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            id={`${idPrefix}-close`}
            type="time"
            aria-label={tr("Closes at")}
            className="h-9 w-[7.5rem]"
            value={value.close ?? ""}
            onChange={(e) => onChange({ ...value, close: e.target.value || null })}
          />
          {overnight(value) && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground"><T s={"next day"} /></span>}
        </>
      )}
    </div>
  );
}

/**
 * Restaurant shift timings (Petpooja's "day end"): when a report day ends,
 * opening hours per weekday, and one-off special days. Bills after midnight
 * on a late night count for the evening they belong to.
 */
export function BusinessDayCard({ branchId, branch }: { branchId: string | null; branch: BranchSettings }) {
  const update = useUpdateBranchSettings(branchId);
  const [dayEnd, setDayEnd] = useState(branch.dayEndTime || "00:00");
  const [useHours, setUseHours] = useState(!!branch.weeklyHours);
  const [week, setWeek] = useState<DayHours[]>(() => branch.weeklyHours ?? DAYS.map(() => ({ ...DEFAULT_DAY })));
  const [special, setSpecial] = useState<DayHoursOverride[]>(() => branch.hoursOverrides ?? []);

  const save = () => {
    if (dayEnd > "12:00") {
      toast.error(tr("The day can end between 00:00 and 12:00 (noon) — e.g. 04:00 for a late-night restaurant"));
      return;
    }
    const bad = [...(useHours ? week : []), ...special].find((d) => !d.closed && (!d.open || !d.close));
    if (bad) {
      toast.error(tr("Give every open day both an opening and a closing time"));
      return;
    }
    update.mutate(
      {
        dayEndTime: dayEnd,
        weeklyHours: useHours ? week : null,
        hoursOverrides: special.length ? special.map((s) => ({ ...s, note: s.note?.trim() || undefined })) : null,
      },
      {
        onSuccess: () => toast.success(tr("Shift timings saved — reports use them from now on")),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save"),
      },
    );
  };

  const endLabel = dayEnd === "00:00" ? "midnight" : dayEnd;

  return (
    <Card className="flex flex-col gap-5 p-6">
      <div>
        <h2 className="text-[18px] font-medium text-foreground"><T s={"Business day & shift timings"} /></h2>
        <p className="text-sm text-muted-foreground">
          <T s={"Decides which day a bill counts for in reports, the dashboard, day closing and the daily order / token numbers. Set the day end a little after your latest closing, so bills settled after midnight stay with the evening they belong to."} />
        </p>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
        <Label htmlFor="day-end"><T s={"Day ends at"} /></Label>
        <div className="flex flex-wrap items-center gap-3">
          <Input id="day-end" type="time" className="h-10 w-[8rem]" value={dayEnd} onChange={(e) => setDayEnd(e.target.value || "00:00")} />
          <span className="text-sm text-muted-foreground">
            <T s={"A report day runs"} />{" "}{endLabel} to {endLabel} next {dayEnd === "00:00" ? "night" : "morning"}
            {dayEnd !== "00:00" && <>{" "}<T s={"— a bill at"} />{" "}{dayEnd > "01:30" ? "01:30" : "00:15"}{" "}<T s={"on Monday counts for Sunday"} /></>}.
          </span>
        </div>
        <p className="text-xs text-muted-foreground"><T s={"Between 00:00 and 12:00 (noon). 00:00 = plain calendar days."} /></p>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="use-hours"><T s={"Opening hours by day"} /></Label>
            <p className="text-xs text-muted-foreground">
              <T s={"A day that closes after midnight (e.g. Sunday till 03:00) keeps those hours in that day, even past the day end above."} />
            </p>
          </div>
          <Switch id="use-hours" checked={useHours} onCheckedChange={setUseHours} />
        </div>
        {useHours && (
          <div className="flex flex-col divide-y divide-border">
            {DAYS.map((name, i) => (
              <div key={name} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className={cn("w-24 text-sm font-medium", week[i].closed && "text-muted-foreground")}>{name}</span>
                <HoursFields idPrefix={`wk-${i}`} value={week[i]} onChange={(v) => setWeek((w) => w.map((d, j) => (j === i ? v : d)))} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium"><T s={"Special days"} /></span>
            <p className="text-xs text-muted-foreground">
              <T s={"One-off timings: a festival night open till 03:00, a holiday you are closed. Wins over the weekly hours for that date."} />
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => setSpecial((s) => [...s, { date: todayIso(), open: "11:00", close: "02:00", closed: false, note: "" }])}
          >
            <Plus className="h-3.5 w-3.5" />{" "}<T s={"Add day"} />
          </Button>
        </div>
        {special.length === 0 ? (
          <p className="text-xs text-muted-foreground"><T s={"None."} /></p>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {special.map((d, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 py-2">
                <Input
                  type="date"
                  aria-label={tr("Date")}
                  className="h-9 w-[10rem]"
                  value={d.date}
                  onChange={(e) => setSpecial((s) => s.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))}
                />
                <HoursFields idPrefix={`sp-${i}`} value={d} onChange={(v) => setSpecial((s) => s.map((x, j) => (j === i ? { ...x, ...v } : x)))} />
                <Input
                  aria-label={tr("Note")}
                  placeholder={tr("Note (optional)")}
                  maxLength={80}
                  className="h-9 min-w-0 flex-1 basis-40"
                  value={d.note ?? ""}
                  onChange={(e) => setSpecial((s) => s.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-muted-foreground hover:text-destructive"
                  aria-label={tr("Remove this day")}
                  onClick={() => setSpecial((s) => s.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Button type="button" onClick={save} disabled={update.isPending} className="self-start">
        {update.isPending ? "Saving…" : "Save shift timings"}
      </Button>
    </Card>
  );
}
