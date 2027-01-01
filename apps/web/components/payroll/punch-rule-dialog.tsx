"use client";

import { T, tr } from "@/lib/i18n/context";

import type { PunchNetwork, PunchRule } from "@nodedr-restaurant/types";
import { Globe, LocateFixed, MapPin, Plus, Settings2, Trash2, Wifi } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { parseLatLng } from "@/components/settings/qr-geofence-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { usePayrollActions, usePunchRule, type PunchRuleView } from "@/hooks/use-payroll";
import { cn } from "@/lib/utils";
import { errMsg } from "./ui";

const RULES: { value: PunchRule; icon: typeof Globe; title: string; hi: string; sub: string }[] = [
  { value: "ANY", icon: Globe, title: "Anywhere", hi: "कहीं से भी", sub: "Staff can punch from any phone, any place." },
  { value: "WIFI", icon: Wifi, title: "Only on the kitchen Wi-Fi", hi: "सिर्फ़ किचन Wi-Fi पर", sub: "Punching works only when the phone is connected to the kitchen Wi-Fi — not on mobile data." },
  { value: "RADIUS", icon: MapPin, title: "Only near the kitchen", hi: "सिर्फ़ किचन के पास", sub: "Punching works only within a set distance of the kitchen. The phone must allow location." },
];

/** Opens the owner's "where can staff punch" settings. */
export function PunchRuleButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Settings2 />{" "}<T s={"Punch rules"} />
      </Button>
      {open && <PunchRuleDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function PunchRuleDialog({ onClose }: { onClose: () => void }) {
  const { branchId } = useBranch();
  const { data, isLoading } = usePunchRule(branchId);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle><T s={"Where can staff punch in / out?"} /></DialogTitle>
        </DialogHeader>
        {isLoading || !data ? <Skeleton className="h-64 rounded-xl" /> : <RuleForm initial={data} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RuleForm({ initial, onClose }: { initial: PunchRuleView; onClose: () => void }) {
  const { branchId } = useBranch();
  const { savePunchRule } = usePayrollActions(branchId);
  const [rule, setRule] = useState<PunchRule>(initial.rule);
  const [networks, setNetworks] = useState<PunchNetwork[]>(initial.networks);
  const [label, setLabel] = useState("Kitchen Wi-Fi");
  const [lat, setLat] = useState(initial.lat != null ? String(initial.lat) : "");
  const [lng, setLng] = useState(initial.lng != null ? String(initial.lng) : "");
  const [radius, setRadius] = useState(String(initial.radiusM || 100));
  const [locating, setLocating] = useState(false);

  const here = initial.yourIp;
  const hereSaved = !!here && networks.some((n) => n.ip === here);

  const useHere = () => {
    if (!("geolocation" in navigator)) return toast.error(tr("This device can't share its location"));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setLat(p.coords.latitude.toFixed(6));
        setLng(p.coords.longitude.toFixed(6));
        toast.success(`Kitchen location set (accurate to about ${Math.round(p.coords.accuracy)} m)`);
      },
      (e) => {
        setLocating(false);
        toast.error(e.code === e.PERMISSION_DENIED ? "Location permission was denied in the browser" : "Couldn't get this device's location");
      },
      { enableHighAccuracy: true, timeout: 20_000 },
    );
  };

  const save = () => {
    const r = Number(radius);
    savePunchRule.mutate(
      {
        rule,
        lat: lat.trim() ? Number(lat) : null,
        lng: lng.trim() ? Number(lng) : null,
        radiusM: Number.isFinite(r) ? Math.round(r) : 100,
        networks,
      },
      {
        onSuccess: () => {
          toast.success(tr("Punch rules saved"));
          onClose();
        },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={tr("Punch rule")}>
        {RULES.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={rule === o.value}
            onClick={() => setRule(o.value)}
            className={cn(
              "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
              rule === o.value ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-secondary/50",
            )}
          >
            <o.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-semibold">
                {o.title} <span className="font-normal text-muted-foreground">/ {o.hi}</span>
              </span>
              <span className="block text-xs text-muted-foreground">{o.sub}</span>
            </span>
          </button>
        ))}
      </div>

      {rule === "WIFI" && (
        <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
          <p className="text-xs text-muted-foreground">
            <T s={"Open this page on a phone that is"} />{" "}<b><T s={"connected to the kitchen Wi-Fi"} /></b>{" "}<T s={"(mobile data off) and tap"} />{" "}<b><T s={"Add this Wi-Fi"} /></b><T s={". If the internet provider changes the connection (e.g. after the router restarts) and staff can't punch, add it again the same way. Add each Wi-Fi if the kitchen has more than one."} />
          </p>
          {networks.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {networks.map((n) => (
                <li key={n.ip} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{n.label || "Wi-Fi"}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{n.ip}</span>
                  </span>
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground" aria-label={`Remove ${n.label || n.ip}`} onClick={() => setNetworks(networks.filter((x) => x.ip !== n.ip))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {here ? (
            hereSaved ? (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400"><T s={"This device's connection ("} />{here}<T s={") is on the list."} /></p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex flex-1 flex-col gap-1">
                  <Label htmlFor="pr-label" className="text-xs">
                    <T s={"Name (this device is on"} />{" "}<span className="font-mono">{here}</span>)
                  </Label>
                  <Input id="pr-label" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
                </div>
                <Button
                  variant="outline"
                  className="gap-1.5"
                  disabled={networks.length >= 10}
                  onClick={() => setNetworks([...networks, { ip: here, label: label.trim() || undefined }])}
                >
                  <Plus className="h-4 w-4" />{" "}<T s={"Add this Wi-Fi"} />
                </Button>
              </div>
            )
          ) : (
            <p className="text-xs text-destructive"><T s={"Couldn't see this device's connection. Reload the page and try again."} /></p>
          )}
        </div>
      )}

      {rule === "RADIUS" && (
        <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
          <p className="text-xs text-muted-foreground">
            <T s={"Stand in the kitchen and tap"} />{" "}<b><T s={"Use this device's location"} /></b><T s={", or paste a Google Maps link of the kitchen."} />
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-1.5" onClick={useHere} disabled={locating}>
              <LocateFixed className="h-4 w-4" /> {locating ? "Finding…" : "Use this device's location"}
            </Button>
            {initial.restaurantLat != null && initial.restaurantLng != null && (
              <Button
                variant="ghost"
                onClick={() => {
                  setLat(String(initial.restaurantLat));
                  setLng(String(initial.restaurantLng));
                }}
              >
                <T s={"Same as QR ordering location"} />
              </Button>
            )}
          </div>
          <Input
            placeholder={tr("Paste a Google Maps link or 21.1702, 72.8311")}
            aria-label={tr("Google Maps link")}
            onChange={(e) => {
              const p = parseLatLng(e.target.value);
              if (p) {
                setLat(p.lat.toFixed(6));
                setLng(p.lng.toFixed(6));
              }
            }}
          />
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="pr-lat" className="text-xs"><T s={"Latitude"} /></Label>
              <Input id="pr-lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="pr-lng" className="text-xs"><T s={"Longitude"} /></Label>
              <Input id="pr-lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="pr-rad" className="text-xs"><T s={"Radius (m)"} /></Label>
              <Input id="pr-rad" inputMode="numeric" value={radius} onChange={(e) => setRadius(e.target.value)} />
            </div>
          </div>
          {lat && lng && (
            <a className="text-xs font-semibold text-primary underline-offset-2 hover:underline" href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">
              <T s={"Check the point on Google Maps"} />
            </a>
          )}
          <p className="text-xs text-muted-foreground"><T s={"100 m suits most kitchens. Phone GPS can be off by 20–50 m indoors, so don't go much below that."} /></p>
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          <T s={"Cancel"} />
        </Button>
        <Button onClick={save} disabled={savePunchRule.isPending}>
          <T s={"Save"} />
        </Button>
      </DialogFooter>
    </div>
  );
}
