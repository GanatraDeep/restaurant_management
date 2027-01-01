"use client";

import { T, tr } from "@/lib/i18n/context";

import type { PunchLocation } from "@nodedr-restaurant/types";
import { Delete, Fingerprint, LogIn, LogOut, MapPin, MonitorSmartphone, UserRound, Wifi } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { KitchenHeader } from "@/components/kitchen/kit";
import { PunchRuleButton } from "@/components/payroll/punch-rule-dialog";
import { errMsg, fmtHours, fmtTime, hoursBetween, Panel } from "@/components/payroll/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useMyPunch, usePayrollActions, type MyPunch, type PunchResult } from "@/hooks/use-payroll";
import { cn } from "@/lib/utils";

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** This device's location, for outlets that only allow punching near the kitchen. */
function getLocation(): Promise<PunchLocation> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("This device can't share its location — use the punch station in the kitchen"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? "Allow location for this site in the browser settings — punching only works at the kitchen"
              : "Couldn't get your location — turn on GPS / location and try again",
          ),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}

/** Runs the punch, first getting the location when the outlet's rule needs it. */
async function withPlace<T>(rule: MyPunch["rule"], run: (location?: PunchLocation) => Promise<T>): Promise<T> {
  return run(rule?.needsLocation ? await getLocation() : undefined);
}

function RuleHint({ rule }: { rule: MyPunch["rule"] }) {
  if (!rule || rule.rule === "ANY") return null;
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {rule.rule === "WIFI" ? <Wifi className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
      {rule.rule === "WIFI" ? "Works only on the kitchen Wi-Fi / सिर्फ़ किचन Wi-Fi पर" : "Works only at the kitchen — allow location / सिर्फ़ किचन पर"}
    </p>
  );
}

function Clock() {
  const now = useNow();
  return (
    <div className="text-center">
      <p className="font-mono text-4xl font-extrabold tabular-nums tracking-tight sm:text-6xl">
        {now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
    </div>
  );
}

function SelfPunch({ branchId }: { branchId: string | null }) {
  const { data, isLoading } = useMyPunch(branchId);
  const { punchSelf } = usePayrollActions(branchId);
  const now = useNow(30_000);
  const [locating, setLocating] = useState(false);
  if (isLoading) return <Skeleton className="h-72 rounded-2xl" />;
  if (!data?.employee)
    return (
      <Panel>
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <UserRound className="h-10 w-10 text-muted-foreground" />
          <p className="text-base font-bold"><T s={"Your login is not linked to a staff profile here"} /></p>
          <p className="max-w-sm text-sm text-muted-foreground">
            <T s={"Ask the owner to open"} />{" "}<b><T s={"Staff & Pay"} /></b><T s={", edit your profile and pick your login. Or punch with your PIN on the punch station."} />
          </p>
        </div>
      </Panel>
    );
  const open = data.open;
  const worked = data.today.reduce((s, p) => s + hoursBetween(p.inAt, p.outAt ?? (p.id === open?.id ? now.toISOString() : null)), 0);
  const go = async () => {
    setLocating(!!data.rule?.needsLocation);
    try {
      const res = await withPlace(data.rule, (location) => {
        setLocating(false);
        return punchSelf.mutateAsync(location);
      });
      toast.success(res.action === "IN" ? `Punched in at ${fmtTime(res.punch.inAt)}` : `Punched out at ${fmtTime(res.punch.outAt)}`);
      if (res.forgotten) toast.warning(`You never punched out on ${new Date(res.forgotten.inAt).toLocaleDateString("en-IN")} — tell the owner the time you left`);
    } catch (e) {
      toast.error(errMsg(e), { duration: 8000 });
    } finally {
      setLocating(false);
    }
  };
  return (
    <Panel>
      <div className="flex flex-col items-center gap-4 sm:gap-5 sm:py-4">
        <p className="text-sm text-muted-foreground">
          <T s={"Hi"} />{" "}<b className="text-foreground">{data.employee.name}</b>
          {data.employee.designation ? ` · ${data.employee.designation}` : ""}
        </p>
        <Clock />
        <button
          type="button"
          onClick={() => void go()}
          disabled={punchSelf.isPending || locating}
          className={cn(
            "flex h-36 w-36 flex-col sm:h-44 sm:w-44 items-center justify-center gap-2 rounded-full text-lg font-extrabold text-white shadow-lg transition-transform active:scale-95 disabled:opacity-60",
            open ? "bg-[#C9524F] hover:bg-[#b5443f]" : "bg-[#2f7139] hover:bg-[#276030]",
          )}
        >
          {open ? <LogOut className="h-10 w-10" /> : <LogIn className="h-10 w-10" />}
          {locating ? "Finding you…" : open ? "Punch Out" : "Punch In"}
        </button>
        <RuleHint rule={data.rule} />
        <p className="text-sm">
          {open ? (
            <><T s={"In since"} />{" "}<b>{fmtTime(open.inAt)}</b></>
          ) : (
            "You are punched out"
          )}
          {" · "}<T s={"Today"} />{" "}<b>{fmtHours(worked)}</b>
        </p>
        {data.today.length > 0 && (
          <div className="w-full max-w-sm divide-y divide-border rounded-xl border border-border text-sm">
            {data.today.map((p) => (
              <div key={p.id} className="flex justify-between px-3 py-2">
                <span>{fmtTime(p.inAt)} → {p.outAt ? fmtTime(p.outAt) : "…"}</span>
                <span className="tabular-nums text-muted-foreground">{p.outAt ? fmtHours(hoursBetween(p.inAt, p.outAt)) : "working"}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

/** A shared tablet at the door: staff type their PIN to punch in or out. */
function Station({ branchId }: { branchId: string | null }) {
  const [pin, setPin] = useState("");
  const [last, setLast] = useState<PunchResult | null>(null);
  const { punchPin } = usePayrollActions(branchId);
  const { data: me } = useMyPunch(branchId);
  useEffect(() => {
    if (!last) return;
    const t = setTimeout(() => setLast(null), 5000);
    return () => clearTimeout(t);
  }, [last]);
  const submit = (p = pin) => {
    if (p.length < 4) return;
    withPlace(me?.rule, (location) => punchPin.mutateAsync({ pin: p, location }))
      .then((r) => setLast(r))
      .catch((e: unknown) => toast.error(errMsg(e), { duration: 8000 }))
      .finally(() => setPin(""));
  };
  const press = (d: string) => {
    if (punchPin.isPending) return;
    const next = (pin + d).slice(0, 6);
    setPin(next);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPin((p) => (p + e.key).slice(0, 6));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") document.getElementById("pin-go")?.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <Panel>
      <div className="flex flex-col items-center gap-5 py-2">
        <Clock />
        {last ? (
          <div
            role="status"
            className={cn(
              "flex w-full max-w-sm flex-col items-center gap-1 rounded-2xl px-4 py-8 text-center text-white",
              last.action === "IN" ? "bg-[#2f7139]" : "bg-[#C9524F]",
            )}
          >
            {last.action === "IN" ? <LogIn className="h-10 w-10" /> : <LogOut className="h-10 w-10" />}
            <p className="text-2xl font-extrabold">{last.employee.name}</p>
            <p className="text-lg">
              {last.action === "IN" ? "Punched IN" : "Punched OUT"} at {fmtTime(last.action === "IN" ? last.punch.inAt : last.punch.outAt)}
            </p>
            {last.action === "OUT" && <p className="text-sm opacity-90"><T s={"Worked"} />{" "}{fmtHours(hoursBetween(last.punch.inAt, last.punch.outAt))}</p>}
            {last.forgotten && <p className="mt-2 rounded-lg bg-black/20 px-2 py-1 text-xs"><T s={"No punch out on"} />{" "}{new Date(last.forgotten.inAt).toLocaleDateString("en-IN")}{" "}<T s={"— tell the owner"} /></p>}
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-muted-foreground"><T s={"Enter your PIN to punch in or out"} /></p>
            <RuleHint rule={me?.rule} />
            <div className="flex h-12 items-center gap-3" aria-label={`${pin.length} digits entered`}>
              {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                <span key={i} className={cn("h-4 w-4 rounded-full border-2 border-primary", i < pin.length && "bg-primary")} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button key={d} type="button" onClick={() => press(d)} className="h-16 w-20 rounded-2xl border border-border bg-secondary text-2xl font-bold active:scale-95">
                  {d}
                </button>
              ))}
              <button type="button" aria-label={tr("Delete")} onClick={() => setPin((p) => p.slice(0, -1))} className="flex h-16 w-20 items-center justify-center rounded-2xl border border-border active:scale-95">
                <Delete className="h-6 w-6" />
              </button>
              <button type="button" onClick={() => press("0")} className="h-16 w-20 rounded-2xl border border-border bg-secondary text-2xl font-bold active:scale-95">
                0
              </button>
              <button
                id="pin-go"
                type="button"
                onClick={() => submit()}
                disabled={pin.length < 4 || punchPin.isPending}
                className="flex h-16 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground active:scale-95 disabled:opacity-40"
                aria-label={tr("Punch")}
              >
                <Fingerprint className="h-7 w-7" />
              </button>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

function PunchInner() {
  const { branchId } = useBranch();
  const { data: me } = useCurrentUser();
  const params = useSearchParams();
  const router = useRouter();
  const station = params.get("station") === "1";
  const manager = hasPermission(me?.user, "payroll.manage");
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <KitchenHeader
        eyebrow="Staff & Payroll"
        icon="punch"
        title={{ en: station ? "Punch station" : "Punch In / Out", hi: station ? "पंच स्टेशन" : "पंच इन / आउट" }}
        sub={station ? { en: "Keep this open on a tablet at the door — each person types their own PIN", hi: "दरवाज़े पर टैबलेट पर खुला रखें — हर कोई अपना PIN डाले", gu: "આને દરવાજા પર ટેબ્લેટ પર ખુલ્લો રાખો - દરેક વ્યક્તિ પોતાનો પિન ટાઈપ કરે છે", mr: "हे दारावरील टॅब्लेटवर उघडे ठेवा — प्रत्येक व्यक्ती स्वतःचा पिन टाइप करते" } : undefined}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => router.replace(station ? "/staff/punch" : "/staff/punch?station=1")}>
              {station ? <UserRound /> : <MonitorSmartphone />}
              {station ? "My punch" : "Punch station (PIN)"}
            </Button>
            {manager && <PunchRuleButton />}
            {manager && (
              <Link href="/staff/attendance" className="text-sm font-semibold text-primary underline-offset-2 hover:underline">
                <T s={"See attendance"} />
              </Link>
            )}
          </>
        }
      />
      {station ? <Station branchId={branchId} /> : <SelfPunch branchId={branchId} />}
    </div>
  );
}

export default function PunchPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <PunchInner />
    </Suspense>
  );
}
