"use client";

import { T, tr } from "@/lib/i18n/context";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  RESTAURANT_NAME_MAX_LENGTH,
  TAX_REGIME_PRESETS,
  TAX_REGIMES,
  type TaxMode,
  type TaxRegime,
} from "@nodedr-restaurant/types";
import { KioskCard } from "@/components/settings/kiosk-card";
import { BusinessDayCard } from "@/components/settings/business-day-card";
import { QrGeofenceCard } from "@/components/settings/qr-geofence-card";
import { BranchesCard } from "@/components/settings/branches-card";
import { TakeawayChargeCard } from "@/components/settings/takeaway-charge-card";
import { PrintingCard } from "@/components/settings/printing-card";
import { AppsCard } from "@/components/settings/apps-card";
import { ClearTestDataCard } from "@/components/settings/clear-test-data-card";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useNotificationMute } from "@/hooks/use-notification-mute";
import { usePaymentSound } from "@/hooks/use-payment-sound";
import {
  useSettings,
  useUpdateBranchSettings,
  useUpdateRestaurantSettings,
  useUploadRestaurantLogo,
  type BranchSettings,
  type RestaurantSettings,
} from "@/hooks/use-settings";
import { ApiError } from "@/lib/api";
import { useCurrentUser } from "@/hooks/use-auth";

/** Rasoi OS has the POS too: billing, ordering and printing settings show. */
const SHOW_POS_SETTINGS = true;

export default function SettingsPage() {
  const { branchId } = useBranch();
  const { data, isLoading } = useSettings(branchId);
  const { data: me } = useCurrentUser();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground"><T s={"Settings"} /></h1>
        <p className="text-sm text-muted-foreground"><T s={"Kitchen, branch and staff setup"} /></p>
      </div>

      <SettingsTabs />

      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : (
        <GeneralSettingsForm
          key={`${data.restaurant.id}-${data.branch.id}`}
          restaurant={data.restaurant}
          branch={data.branch}
          branchId={branchId}
        />
      )}

      {data && me && ["OWNER", "ADMINISTRATOR"].includes(me.user.roleName) && <BranchesCard />}

      {data && (
        <OnlineOrdersCard key={data.branch.id} branchId={branchId} branch={data.branch} hasUpi={!!data.restaurant.upiVpa} />
      )}

      {data && <QrGeofenceCard key={`geo-${data.branch.id}`} branchId={branchId} branch={data.branch} />}

      {data && <BusinessDayCard key={`day-${data.branch.id}`} branchId={branchId} branch={data.branch} />}

      {data && <TakeawayChargeCard key={`takeaway-${data.branch.id}`} branchId={branchId} branch={data.branch} />}

      {data && <KioskCard key={`kiosk-${data.branch.id}`} branchId={branchId} branch={data.branch} />}

      <NotificationSettingsCard />

      {data && <TokenCard key={`token-${data.branch.id}`} branchId={branchId} enabled={data.branch.tokenEnabled} />}

      <PrintingCard />

      <AppsCard />

      {data && me?.user.roleName === "OWNER" && (
        <ClearTestDataCard key={`clear-${data.branch.id}`} branchId={branchId} branchName={data.branch.name} />
      )}
    </div>
  );
}

function OnlineOrdersCard({
  branchId,
  branch,
  hasUpi,
}: {
  branchId: string | null;
  branch: { autoConfirmOrders: boolean; autoConfirmReservations: boolean; qrPayFirst: boolean; qrOtpRequired: boolean; qrCollectGuestInfo: boolean };
  hasUpi: boolean;
}) {
  const update = useUpdateBranchSettings(branchId);
  const save = (dto: {
    autoConfirmOrders?: boolean;
    autoConfirmReservations?: boolean;
    qrPayFirst?: boolean;
    qrOtpRequired?: boolean;
    qrCollectGuestInfo?: boolean;
  }) =>
    update.mutate(dto, {
      onSuccess: () => toast.success(tr("Saved")),
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save"),
    });

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="text-[18px] font-medium text-foreground"><T s={"Online orders & table bookings"} /></h2>
        <p className="text-sm text-muted-foreground">
          <T s={"Choose whether orders from your table QR codes and website, and table bookings, are accepted automatically or wait for you to accept them. You can always cancel an order or booking from its window."} />
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="auto-confirm-orders"><T s={"Auto-confirm online orders"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"Off = each new order rings, then waits for you to Accept or Reject before it reaches the kitchen. On = sent to the kitchen straight away."} />
          </p>
        </div>
        <Switch
          id="auto-confirm-orders"
          checked={branch.autoConfirmOrders}
          disabled={update.isPending}
          onCheckedChange={(v) => save({ autoConfirmOrders: v })}
        />
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="auto-confirm-bookings"><T s={"Auto-confirm table bookings"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"Off = new bookings wait for you to Accept. On = confirmed automatically."} />
          </p>
        </div>
        <Switch
          id="auto-confirm-bookings"
          checked={branch.autoConfirmReservations}
          disabled={update.isPending}
          onCheckedChange={(v) => save({ autoConfirmReservations: v })}
        />
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="qr-guest-info"><T s={"Table QR: ask guest’s name and number"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"On = guests enter their name and mobile before their first order (shown on the order, saved as a customer). Off = guests go straight to the menu and order. The takeaway QR always asks, so the counter can call them."} />
          </p>
        </div>
        <Switch
          id="qr-guest-info"
          checked={branch.qrCollectGuestInfo}
          disabled={update.isPending}
          onCheckedChange={(v) => save({ qrCollectGuestInfo: v })}
        />
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="qr-otp"><T s={"QR orders: verify phone by WhatsApp OTP"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"On = a guest’s number is confirmed once with a WhatsApp code before their first QR order. Off = guests just enter their name and number and start ordering."} />
          </p>
        </div>
        <Switch
          id="qr-otp"
          checked={branch.qrOtpRequired}
          disabled={update.isPending}
          onCheckedChange={(v) => save({ qrOtpRequired: v })}
        />
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="qr-pay-first"><T s={"Table QR orders: pay first"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"On = after ordering, guests see a UPI QR for the exact amount and pay before anything is cooked. The order waits on the Kitchen Display until you see the money and tap Payment received."} />
            {!hasUpi && " Add your UPI ID above to use this."}
          </p>
        </div>
        <Switch
          id="qr-pay-first"
          checked={branch.qrPayFirst}
          disabled={update.isPending || (!hasUpi && !branch.qrPayFirst)}
          onCheckedChange={(v) => save({ qrPayFirst: v })}
        />
      </div>
    </Card>
  );
}

/** Token restaurants: a number per order, called out when the food is ready. */
function TokenCard({ branchId, enabled }: { branchId: string | null; enabled: boolean }) {
  const update = useUpdateBranchSettings(branchId);
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[18px] font-medium text-foreground"><T s={"Token system"} /></h2>
          <p className="text-sm text-muted-foreground">
            <T s={"Every order gets a token number for the day (1, 2, 3…). It is printed large on the KOT and the bill, and a token slip for the guest prints together with the order’s first KOT."} />
          </p>
        </div>
        <Switch
          aria-label={tr("Token system")}
          checked={enabled}
          disabled={update.isPending}
          onCheckedChange={(v) =>
            update.mutate(
              { tokenEnabled: v },
              {
                onSuccess: () => toast.success(v ? "Token system on" : "Token system off"),
                onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save"),
              },
            )
          }
        />
      </div>
    </Card>
  );
}

function NotificationSettingsCard() {
  const [muted, toggleMuted] = useNotificationMute();
  const [paySound, setPaySound] = usePaymentSound();

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="text-[18px] font-medium text-foreground"><T s={"Notifications"} /></h2>
        <p className="text-sm text-muted-foreground">
          <T s={"Photo approvals, overdue checklists and AMC reminders on this device."} />
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="notification-sound"><T s={"Notification sound"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"Plays a chime when a new notification arrives. This only affects this device/browser."} />
          </p>
        </div>
        <Switch
          id="notification-sound"
          checked={!muted}
          onCheckedChange={() => toggleMuted()}
        />
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="payment-sound"><T s={"Payment received sound"} /></Label>
          <p className="text-xs text-muted-foreground">
            <T s={"Chime and voice (&ldquo;Payment received, ₹150&rdquo;) at checkout and on the customer display. Off by default; only affects this device/browser."} />
          </p>
        </div>
        <Switch id="payment-sound" checked={paySound} onCheckedChange={setPaySound} />
      </div>
    </Card>
  );
}

function GeneralSettingsForm({
  restaurant,
  branch,
  branchId,
}: {
  restaurant: RestaurantSettings;
  branch: BranchSettings;
  branchId: string | null;
}) {
  const [name, setName] = useState(restaurant.name);
  const [legalName, setLegalName] = useState(restaurant.legalName ?? "");
  const [logoUrl, setLogoUrl] = useState<string | null>(restaurant.logoUrl);
  const [currency, setCurrency] = useState(restaurant.currency);
  const [timezone, setTimezone] = useState(restaurant.timezone);
  const [upiVpa, setUpiVpa] = useState(restaurant.upiVpa ?? "");
  const [upiPayeeName, setUpiPayeeName] = useState(restaurant.upiPayeeName ?? "");
  const [receiptFooter, setReceiptFooter] = useState(restaurant.receiptFooter ?? "");
  const [loyaltyPointValue, setLoyaltyPointValue] = useState(restaurant.loyaltyPointValue);
  const [loyaltyEarnPerCurrency, setLoyaltyEarnPerCurrency] = useState(
    String(restaurant.loyaltyEarnPerCurrency),
  );
  const logoInputRef = useRef<HTMLInputElement>(null);
  const uploadLogo = useUploadRestaurantLogo();

  const [branchName, setBranchName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? "");
  const [phone, setPhone] = useState(branch.phone ?? "");
  const [gstNumber, setGstNumber] = useState(branch.gstNumber ?? "");
  const [country, setCountry] = useState(branch.country);
  const [taxRegime, setTaxRegime] = useState<TaxRegime>(branch.taxRegime);
  const [taxMode, setTaxMode] = useState<TaxMode>(branch.taxMode);
  const [taxLabel, setTaxLabel] = useState(branch.taxLabel ?? "");
  const [taxId, setTaxId] = useState(branch.taxId ?? "");

  const preset = TAX_REGIME_PRESETS[taxRegime];

  const updateRestaurant = useUpdateRestaurantSettings(branchId);
  const updateBranch = useUpdateBranchSettings(branchId);

  const onSubmitRestaurant = (e: React.FormEvent) => {
    e.preventDefault();
    updateRestaurant.mutate(
      {
        name,
        legalName: legalName || undefined,
        logoUrl,
        currency,
        timezone,
        upiVpa: upiVpa.trim() || null,
        upiPayeeName: upiPayeeName.trim() || null,
        receiptFooter: receiptFooter.trim() || null,
        loyaltyPointValue: Number(loyaltyPointValue) || 0,
        loyaltyEarnPerCurrency: Number(loyaltyEarnPerCurrency) || 1,
      },
      {
        onSuccess: () => toast.success(tr("Restaurant details saved")),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save"),
      },
    );
  };

  const onSubmitBranch = (e: React.FormEvent) => {
    e.preventDefault();
    updateBranch.mutate(
      {
        name: branchName,
        address: address || undefined,
        phone: phone || undefined,
        gstNumber: gstNumber || undefined,
        country,
        taxRegime,
        taxMode,
        taxLabel: taxLabel || null,
        taxId: taxId || null,
      },
      {
        onSuccess: () => toast.success(tr("Branch details saved")),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save"),
      },
    );
  };

  const onRegimeChange = (value: TaxRegime | null) => {
    if (!value) return;
    setTaxRegime(value);
    // Switching regimes resets to that regime's own mode/country by
    // default — a picker that silently kept the old mode would quietly
    // mis-price every item on this branch (see settings.service.ts).
    setTaxMode(TAX_REGIME_PRESETS[value].defaultMode);
    setCountry(TAX_REGIME_PRESETS[value].defaultCountry);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card className="flex flex-col gap-4 p-6">
        <h2 className="text-[18px] font-medium text-foreground"><T s={"Restaurant"} /></h2>
        <form onSubmit={onSubmitRestaurant} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label><T s={"Logo"} /></Label>
            <div className="flex items-center gap-4">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  uploadLogo.mutate(file, {
                    onSuccess: (res) => setLogoUrl(res.url),
                    onError: (err) =>
                      toast.error(err instanceof ApiError ? err.message : "Could not upload logo"),
                  });
                }}
              />
              {logoUrl ? (
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                  {/* eslint-disable-next-line @next/next/no-img-element -- uploaded asset served from the backend, not a Next-optimizable remote source */}
                  <img src={logoUrl} alt="" className="h-full w-full object-contain" />
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl(null);
                      if (logoInputRef.current) logoInputRef.current.value = "";
                    }}
                    className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-background/80 text-foreground"
                    aria-label={tr("Remove logo")}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={uploadLogo.isPending}
                  className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span className="text-[10px]">
                    {uploadLogo.isPending ? "Uploading…" : "Upload"}
                  </span>
                </button>
              )}
              <p className="text-xs text-muted-foreground">
                <T s={"Shows in the top bar instead of the Rasoi OS mark. Square, at least 256×256px, PNG with a transparent background works best."} />
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="r-name"><T s={"Name"} /></Label>
            <Input
              id="r-name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, RESTAURANT_NAME_MAX_LENGTH))}
              maxLength={RESTAURANT_NAME_MAX_LENGTH}
              required
            />
            <p className="text-right text-xs text-muted-foreground">
              {name.length}/{RESTAURANT_NAME_MAX_LENGTH}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="r-legal"><T s={"Legal name"} /></Label>
            <Input id="r-legal" value={legalName} onChange={(e) => setLegalName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-currency"><T s={"Currency"} /></Label>
              <Input
                id="r-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                maxLength={3}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-timezone"><T s={"Timezone"} /></Label>
              <Input id="r-timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
            </div>
          </div>

          {SHOW_POS_SETTINGS && (
          <>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="text-sm font-medium text-foreground"><T s={"Loyalty program"} /></h3>
            <p className="text-xs text-muted-foreground">
              <T s={"How customers earn and redeem points at checkout."} />
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-loyalty-earn"><T s={"Earn 1 point per"} /></Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">{currency}</span>
                <Input
                  id="r-loyalty-earn"
                  type="number"
                  min="1"
                  step="1"
                  value={loyaltyEarnPerCurrency}
                  onChange={(e) => setLoyaltyEarnPerCurrency(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-loyalty-value"><T s={"1 point redeems for"} /></Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">{currency}</span>
                <Input
                  id="r-loyalty-value"
                  type="number"
                  min="0"
                  step="0.01"
                  value={loyaltyPointValue}
                  onChange={(e) => setLoyaltyPointValue(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>
          </>
          )}

          {SHOW_POS_SETTINGS && (
          <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-upi"><T s={"UPI id (for QR payments)"} /></Label>
              <Input
                id="r-upi"
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                placeholder="yourshop@okbank"
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">
                <T s={"Shown as a scannable QR at checkout and on the customer display, with the exact bill amount filled in."} />
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="r-upi-name"><T s={"UPI payee name"} /></Label>
              <Input
                id="r-upi-name"
                value={upiPayeeName}
                onChange={(e) => setUpiPayeeName(e.target.value)}
                placeholder={name}
                maxLength={60}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="r-footer"><T s={"Bill footer"} /></Label>
            <Input
              id="r-footer"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              placeholder={tr("Thank you! Visit again.")}
              maxLength={120}
            />
            <p className="text-xs text-muted-foreground">
              <T s={"The last line of every printed bill, e.g. &ldquo;Thanks! Connect with us @yourhandle&rdquo;. Bills with an amount due also print a UPI Scan & Pay QR when a UPI id is set."} />
            </p>
          </div>
          </>
          )}

          <Button type="submit" disabled={updateRestaurant.isPending} className="self-start">
            {updateRestaurant.isPending ? "Saving…" : "Save restaurant"}
          </Button>
        </form>
      </Card>

      <Card className="flex flex-col gap-4 p-6">
        <h2 className="text-[18px] font-medium text-foreground"><T s={"This branch"} /></h2>
        <form onSubmit={onSubmitBranch} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="b-name"><T s={"Branch name"} /></Label>
            <Input id="b-name" value={branchName} onChange={(e) => setBranchName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="b-address"><T s={"Address"} /></Label>
            <Input id="b-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="b-phone"><T s={"Phone"} /></Label>
              <Input id="b-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="b-gst"><T s={"GST number"} /></Label>
              <Input id="b-gst" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} />
            </div>
          </div>

          {SHOW_POS_SETTINGS && (
          <>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="text-sm font-medium text-foreground"><T s={"Tax"} /></h3>
            <p className="text-xs text-muted-foreground">
              <T s={"Picks how menu prices and receipts handle tax for this branch."} />
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="b-tax-regime"><T s={"Region / regime"} /></Label>
              <Select value={taxRegime} onValueChange={onRegimeChange}>
                <SelectTrigger id="b-tax-regime">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAX_REGIMES.map((regime) => (
                    <SelectItem key={regime} value={regime}>
                      {TAX_REGIME_PRESETS[regime].displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="b-tax-mode"><T s={"Menu prices are"} /></Label>
              <Select value={taxMode} onValueChange={(v) => setTaxMode(v as TaxMode)}>
                <SelectTrigger id="b-tax-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INCLUSIVE"><T s={"Tax-inclusive"} /></SelectItem>
                  <SelectItem value="EXCLUSIVE"><T s={"Tax-exclusive (tax added at checkout)"} /></SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {preset.exampleRates}{" "}<T s={"— set the exact rate per menu item under Menu."} />
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="b-country"><T s={"Country code"} /></Label>
              <Input
                id="b-country"
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase())}
                maxLength={2}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="b-tax-id">{TAX_REGIME_PRESETS[taxRegime].taxIdLabel}</Label>
              <Input id="b-tax-id" value={taxId} onChange={(e) => setTaxId(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="b-tax-label"><T s={"Receipt label override (optional)"} /></Label>
            <Input
              id="b-tax-label"
              value={taxLabel}
              onChange={(e) => setTaxLabel(e.target.value)}
              placeholder={preset.taxLabel}
            />
          </div>

          </>
          )}
          <Button type="submit" disabled={updateBranch.isPending} className="self-start">
            {updateBranch.isPending ? "Saving…" : "Save branch"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
