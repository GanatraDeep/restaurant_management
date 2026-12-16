"use client";

import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  LayoutGrid,
  Minus,
  Phone,
  Plus,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { StoreBranch } from "@/lib/storefront/store";
import { cn } from "@/lib/utils";
import { Drawer, SfButton, SfInput } from "./store-ui";
import {
  FloorPicker,
  demoFloorPlan,
  type FloorPlan,
} from "./store-floor-picker";

/** Same list as the server's BOOKING_OCCASIONS. */
export const OCCASIONS = [
  "Birthday",
  "Anniversary",
  "Party",
  "Date night",
  "Family meal",
  "Business meal",
] as const;

export interface BookingRequest {
  name: string;
  phone: string;
  guests: number;
  date: string;
  time: string;
  occasion?: (typeof OCCASIONS)[number];
  note?: string;
  tableId?: string;
}

export interface BookingResult {
  id: string;
  status: string;
  reservedAt: string;
  guests: number;
  table?: string | null;
  outlet: { name: string; phone: string | null; address: string | null };
}

/** How the booking drawer talks to the server (or doesn't, in a preview). */
export interface BookingApi {
  loadSlots: (branchId: string, date: string) => Promise<{ slots: string[] }>;
  /** The floor plan for a slot, when the outlet lets guests pick a table. */
  loadFloorPlan?: (
    branchId: string,
    q: { date: string; time: string; guests: number },
  ) => Promise<FloorPlan>;
  /** Missing in previews and template demos: the form is shown, nothing is sent. */
  submit?: (branchId: string, dto: BookingRequest) => Promise<BookingResult>;
  /** Prefill from the signed-in guest. */
  guest?: { name?: string | null; phone?: string | null };
}

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayChip = (iso: string, i: number) => {
  if (i === 0) return "Today";
  if (i === 1) return "Tomorrow";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
  });
};
const timeLabel = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
};
/** "Table 5" whether the table is named "Table 5" or just numbered 5. */
const tableName = (label: string) =>
  /table/i.test(label) ? label : `Table ${label}`;
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

/** Times from 11:00 to 22:00, for template demos with no server. */
export const DEMO_BOOKING_API: BookingApi = {
  loadSlots: async () => ({
    slots: Array.from(
      { length: 23 },
      (_, i) => `${pad(11 + Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`,
    ),
  }),
  loadFloorPlan: async (_id, q) => demoFloorPlan(q.guests),
};

export function BookingDrawer({
  open,
  onClose,
  branches,
  branchId,
  api,
}: {
  open: boolean;
  onClose: () => void;
  /** Outlets that take bookings. */
  branches: StoreBranch[];
  branchId: string;
  api: BookingApi;
}) {
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) =>
      isoDay(
        new Date(today.getFullYear(), today.getMonth(), today.getDate() + i),
      ),
    );
  }, []);
  const maxDay = useMemo(() => {
    const t = new Date();
    return isoDay(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 30));
  }, []);
  const [outletId, setOutletId] = useState(
    branches.some((b) => b.id === branchId)
      ? branchId
      : (branches[0]?.id ?? ""),
  );
  const [date, setDate] = useState(days[0]);
  const [time, setTime] = useState("");
  const [guests, setGuests] = useState(2);
  const [name, setName] = useState(api.guest?.name ?? "");
  const [phone, setPhone] = useState(api.guest?.phone ?? "");
  const [note, setNote] = useState("");
  const [occasion, setOccasion] = useState<BookingRequest["occasion"]>();
  const [tableId, setTableId] = useState<string | null>(null);
  const [plan, setPlan] = useState<FloorPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<BookingResult | "preview" | null>(null);

  const outlet = branches.find((b) => b.id === outletId) ?? branches[0];
  const maxGuests = outlet?.bookingMaxGuests ?? 20;

  useEffect(() => {
    if (!open || !outlet) return;
    let live = true;
    // Clearing the slot list while the new date loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlots(null);
    setSlotError(null);
    api
      .loadSlots(outlet.id, date)
      .then((r) => {
        if (!live) return;
        setSlots(r.slots);
        setTime((t) => (r.slots.includes(t) ? t : ""));
      })
      .catch(
        (e: unknown) =>
          live &&
          setSlotError(e instanceof Error ? e.message : "Could not load times"),
      );
    return () => {
      live = false;
    };
  }, [open, outlet, date, api]); // `api` must be stable (memoised by the page)

  const picker = !!outlet?.tablePicker && !!api.loadFloorPlan;
  useEffect(() => {
    if (!open || !outlet || !picker || !time || !api.loadFloorPlan) return;
    let live = true;
    // Clearing the old plan while the one for this slot loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlan(null);
    setPlanError(null);
    api
      .loadFloorPlan(outlet.id, { date, time, guests })
      .then((p) => {
        if (!live) return;
        setPlan(p);
        // Drop a pick that no longer suits the new time or party size.
        setTableId((id) =>
          id &&
          p.floors.some((f) =>
            f.tables.some((t) => t.id === id && t.state === "ok"),
          )
            ? id
            : null,
        );
      })
      .catch(
        (e: unknown) =>
          live &&
          setPlanError(
            e instanceof Error ? e.message : "Could not load the tables",
          ),
      );
    return () => {
      live = false;
    };
  }, [open, outlet, picker, date, time, guests, api]);
  const pickedLabel =
    plan?.floors.flatMap((f) => f.tables).find((t) => t.id === tableId)
      ?.label ?? null;

  const phoneDigits = phone.replace(/[\s-]/g, "");
  const ready =
    !!outlet &&
    !!time &&
    name.trim().length >= 2 &&
    /^\+?\d{10,13}$/.test(phoneDigits) &&
    guests >= 1;

  const send = async () => {
    if (!ready || !outlet) return;
    setError(null);
    if (!api.submit) {
      setDone("preview");
      return;
    }
    setSending(true);
    try {
      setDone(
        await api.submit(outlet.id, {
          name: name.trim(),
          phone: phoneDigits,
          guests,
          date,
          time,
          occasion,
          note: note.trim() || undefined,
          tableId: picker && tableId ? tableId : undefined,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your request");
    } finally {
      setSending(false);
    }
  };

  const close = () => {
    onClose();
    if (done) {
      setDone(null);
      setTime("");
      setNote("");
      setOccasion(undefined);
      setTableId(null);
    }
  };

  if (done) {
    const confirmed = done !== "preview" && done.status === "CONFIRMED";
    const outletPhone = done !== "preview" ? done.outlet.phone : outlet?.phone;
    return (
      <Drawer
        open={open}
        onClose={close}
        title="Book a table"
        footer={
          <SfButton className="w-full py-3 text-base" onClick={close}>
            Done
          </SfButton>
        }
      >
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2
            className="h-14 w-14 text-[var(--sf-primary)]"
            strokeWidth={1.5}
          />
          <h3 className="text-xl font-bold">
            {done === "preview"
              ? "This is a preview"
              : confirmed
                ? "Your table is booked"
                : "Request sent"}
          </h3>
          <p className="max-w-xs text-sm text-[var(--sf-muted)]">
            {done === "preview"
              ? "On your live site this sends the request to Reservations in your POS. Nothing was booked."
              : confirmed
                ? "See you soon! Show this at the counter if asked."
                : `${outlet?.name ?? "The restaurant"} will confirm shortly${outletPhone ? " — they may call you" : ""}.`}
          </p>
          <div className="mt-2 w-full rounded-[var(--sf-radius)] border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 text-left text-sm">
            <div className="flex items-center gap-2 font-semibold">
              <CalendarCheck className="h-4 w-4 text-[var(--sf-primary)]" />{" "}
              {longDate(date)}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--sf-muted)]" />{" "}
              {timeLabel(time)}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--sf-muted)]" /> {guests}{" "}
              guest{guests === 1 ? "" : "s"} · {outlet?.name}
            </div>
            {(done !== "preview" ? done.table : pickedLabel) && (
              <div className="mt-1.5 flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-[var(--sf-muted)]" />{" "}
                {tableName(
                  (done !== "preview" ? done.table : pickedLabel) ?? "",
                )}
              </div>
            )}
            {occasion && (
              <div className="mt-1.5 text-[var(--sf-muted)]">{occasion}</div>
            )}
            {outletPhone && (
              <a
                href={`tel:${outletPhone}`}
                className="mt-1.5 flex items-center gap-2 text-[var(--sf-primary)]"
              >
                <Phone className="h-4 w-4" /> {outletPhone}
              </a>
            )}
          </div>
        </div>
      </Drawer>
    );
  }

  return (
    <Drawer
      open={open}
      onClose={close}
      title="Book a table"
      footer={
        <div className="flex flex-col gap-2">
          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          <SfButton
            className="w-full py-3 text-base"
            disabled={!ready || sending}
            onClick={send}
          >
            {sending
              ? "Sending…"
              : time
                ? `Request ${timeLabel(time)} · ${guests} guest${guests === 1 ? "" : "s"}${pickedLabel ? ` · ${pickedLabel}` : ""}`
                : "Pick a time"}
          </SfButton>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {branches.length > 1 && (
          <Field label="Outlet">
            <select
              value={outlet?.id}
              onChange={(e) => setOutletId(e.target.value)}
              className="w-full rounded-[calc(var(--sf-radius)*.7)] border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2.5 text-sm"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Guests">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer guests"
              disabled={guests <= 1}
              onClick={() => setGuests((g) => Math.max(1, g - 1))}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--sf-border)] disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-16 text-center text-lg font-bold tabular-nums">
              {guests}
            </span>
            <button
              type="button"
              aria-label="More guests"
              disabled={guests >= maxGuests}
              onClick={() => setGuests((g) => Math.min(maxGuests, g + 1))}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--sf-border)] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {guests >= maxGuests && outlet?.bookingMaxGuests && (
            <p className="text-xs text-[var(--sf-muted)]">
              For more than {maxGuests} guests, please call{" "}
              {outlet.phone ? (
                <a className="underline" href={`tel:${outlet.phone}`}>
                  {outlet.phone}
                </a>
              ) : (
                "the restaurant"
              )}
              .
            </p>
          )}
        </Field>

        <Field label="Day">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {days.map((d, i) => (
              <Chip key={d} on={date === d} onClick={() => setDate(d)}>
                {dayChip(d, i)}
              </Chip>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--sf-muted)]">
            Another date
            <SfInput
              type="date"
              value={date}
              min={days[0]}
              max={maxDay}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="w-auto py-1.5"
            />
          </label>
        </Field>

        <Field label="Time">
          {slotError ? (
            <p className="text-sm text-red-600">{slotError}</p>
          ) : slots === null ? (
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-9 animate-pulse rounded-[calc(var(--sf-radius)*.7)] bg-[var(--sf-soft)]"
                />
              ))}
            </div>
          ) : slots.length === 0 ? (
            <p className="rounded-[var(--sf-radius)] bg-[var(--sf-soft)] p-3 text-sm text-[var(--sf-muted)]">
              No tables can be booked on this day. Please pick another day.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((s) => (
                <Chip
                  key={s}
                  on={time === s}
                  onClick={() => setTime(s)}
                  className="justify-center"
                >
                  {timeLabel(s)}
                </Chip>
              ))}
            </div>
          )}
        </Field>

        {picker && time && (
          <Field label="Choose your table (optional)">
            {planError ? (
              <p className="text-sm text-red-600">{planError}</p>
            ) : plan === null ? (
              <div className="h-40 animate-pulse rounded-[var(--sf-radius)] bg-[var(--sf-soft)]" />
            ) : plan.floors.length === 0 ? (
              <p className="text-sm text-[var(--sf-muted)]">
                The restaurant will give you a table.
              </p>
            ) : (
              <FloorPicker plan={plan} value={tableId} onChange={setTableId} />
            )}
          </Field>
        )}

        <Field label="Occasion (optional)">
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <Chip
                key={o}
                on={occasion === o}
                onClick={() => setOccasion((v) => (v === o ? undefined : o))}
              >
                {o}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Your details">
          <SfInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            autoComplete="name"
            maxLength={60}
          />
          <SfInput
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Mobile number"
            inputMode="tel"
            autoComplete="tel"
            maxLength={16}
          />
        </Field>

        <Field label="Special requests (optional)">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Decoration, cake at 9 pm, high chair, wheelchair access, quiet corner…"
            className="w-full resize-none rounded-[calc(var(--sf-radius)*.7)] border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2.5 text-sm placeholder:text-[var(--sf-muted)] focus:border-[var(--sf-primary)] focus:outline-none"
          />
          {note.length > 400 && (
            <span className="self-end text-xs text-[var(--sf-muted)]">
              {500 - note.length} left
            </span>
          )}
        </Field>

        {outlet?.bookingNote && (
          <p className="rounded-[var(--sf-radius)] bg-[var(--sf-soft)] p-3 text-xs text-[var(--sf-muted)]">
            {outlet.bookingNote}
          </p>
        )}
      </div>
    </Drawer>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
  className,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "flex shrink-0 items-center rounded-[calc(var(--sf-radius)*.7)] border px-3 py-2 text-sm font-medium whitespace-nowrap transition",
        on
          ? "border-[var(--sf-primary)] bg-[var(--sf-primary)] text-[var(--sf-on-primary)]"
          : "border-[var(--sf-border)] bg-[var(--sf-surface)] hover:bg-[var(--sf-soft)]",
        className,
      )}
    >
      {children}
    </button>
  );
}
