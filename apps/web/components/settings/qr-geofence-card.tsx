"use client";

import { T, tr } from "@/lib/i18n/context";

import type { GeofenceScope } from "@nodedr-restaurant/types";
import { ExternalLink, LocateFixed, MapPin } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useUpdateBranchSettings, type BranchSettings } from "@/hooks/use-settings";
import { ApiError } from "@/lib/api";

const SCOPES: { value: GeofenceScope; label: string }[] = [
  { value: "BOTH", label: "Table QR and takeaway QR" },
  { value: "TABLE", label: "Table QR only" },
  { value: "TAKEAWAY", label: "Takeaway QR only" },
];

/** Pulls "lat,lng" out of a pasted Google Maps link or plain "21.17, 72.83". */
export function parseLatLng(text: string): { lat: number; lng: number } | null {
  const patterns = [/@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

/**
 * QR ordering only from inside the restaurant: a forwarded photo of a table
 * or takeaway QR can't be used to place fake orders from elsewhere.
 */
export function QrGeofenceCard({ branchId, branch }: { branchId: string | null; branch: BranchSettings }) {
  const update = useUpdateBranchSettings(branchId);
  const [enabled, setEnabled] = useState(branch.geoFenceEnabled);
  const [scope, setScope] = useState<GeofenceScope>(branch.geoFenceScope ?? "BOTH");
  const [lat, setLat] = useState(branch.geoLat != null ? String(branch.geoLat) : "");
  const [lng, setLng] = useState(branch.geoLng != null ? String(branch.geoLng) : "");
  const [radius, setRadius] = useState(String(branch.geoRadiusM ?? 150));
  const [paste, setPaste] = useState("");
  const [locating, setLocating] = useState(false);

  const hasPoint = lat.trim() !== "" && lng.trim() !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));

  const useHere = () => {
    if (!("geolocation" in navigator)) {
      toast.error(tr("This device can't share its location"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        toast.success(`Location set (accurate to about ${Math.round(pos.coords.accuracy)} m) — check it on the map, then Save`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? "Location permission was denied in the browser" : "Couldn't get this device's location");
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const applyPaste = (text: string) => {
    setPaste(text);
    const p = parseLatLng(text);
    if (p) {
      setLat(p.lat.toFixed(6));
      setLng(p.lng.toFixed(6));
    }
  };

  const save = () => {
    if (enabled && !hasPoint) {
      toast.error(tr("Set the restaurant's location first"));
      return;
    }
    const r = Math.round(Number(radius));
    if (!Number.isFinite(r) || r < 20 || r > 5000) {
      toast.error(tr("Radius must be between 20 m and 5000 m"));
      return;
    }
    update.mutate(
      {
        geoFenceEnabled: enabled,
        geoFenceScope: scope,
        geoLat: hasPoint ? Number(lat) : null,
        geoLng: hasPoint ? Number(lng) : null,
        geoRadiusM: r,
      },
      {
        onSuccess: () => toast.success(enabled ? "Location check is on for QR orders" : "Saved"),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save"),
      },
    );
  };

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="text-[18px] font-medium text-foreground"><T s={"QR orders only from inside the restaurant"} /></h2>
        <p className="text-sm text-muted-foreground">
          <T s={"Stops fake orders from a QR photo that has been forwarded around. When on, the guest’s phone asks to share its location before ordering, and orders from farther than the radius are turned away. Staff orders (POS, kiosk) are never affected."} />
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="geo-enabled"><T s={"Check the guest’s location"} /></Label>
          <p className="text-xs text-muted-foreground"><T s={"Guests who don’t allow location can still ask the staff to order."} /></p>
        </div>
        <Switch id="geo-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="geo-scope"><T s={"Applies to"} /></Label>
          <Select value={scope} onValueChange={(v) => v && setScope(v as GeofenceScope)}>
            <SelectTrigger id="geo-scope" className="w-full">
              <SelectValue>{SCOPES.find((s) => s.value === scope)?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {SCOPES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="geo-radius"><T s={"Radius (metres)"} /></Label>
          <Input id="geo-radius" type="number" inputMode="numeric" min={20} max={5000} value={radius} onChange={(e) => setRadius(e.target.value)} />
          <p className="text-xs text-muted-foreground"><T s={"150–300 m suits most restaurants (phone GPS drifts indoors)."} /></p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            <MapPin className="h-4 w-4 text-primary" />{" "}<T s={"Restaurant location"} />
          </span>
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={useHere} disabled={locating}>
            <LocateFixed className="h-3.5 w-3.5" />
            {locating ? "Finding…" : "Use this device's location"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          <T s={"Press the button while standing in the restaurant, or paste a Google Maps link / &ldquo;latitude, longitude&rdquo;."} />
        </p>
        <Input placeholder={tr("Paste a Google Maps link or 21.1702, 72.8311")} value={paste} onChange={(e) => applyPaste(e.target.value)} aria-label={tr("Paste a map link")} />
        {paste && !parseLatLng(paste) && (
          <p className="text-xs text-destructive">
            <T s={"Couldn’t read a location from that. Short links (maps.app.goo.gl) don’t carry it: open the link, then copy the address-bar URL."} />
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="geo-lat" className="text-xs"><T s={"Latitude"} /></Label>
            <Input id="geo-lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="21.170200" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="geo-lng" className="text-xs"><T s={"Longitude"} /></Label>
            <Input id="geo-lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="72.831100" />
          </div>
        </div>
        {hasPoint && (
          <a
            href={`https://www.google.com/maps?q=${Number(lat)},${Number(lng)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline"
          >
            <T s={"Check this point on Google Maps"} />{" "}<ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      <Button type="button" onClick={save} disabled={update.isPending} className="self-start">
        {update.isPending ? "Saving…" : "Save"}
      </Button>
    </Card>
  );
}
