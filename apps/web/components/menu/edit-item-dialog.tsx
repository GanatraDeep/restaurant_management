"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { JainBadge } from "@/components/menu/jain-badge";
import { ItemAddOnsField } from "@/components/menu/add-ons-dialog";
import { routeFields, routeOf, TicketRouteField, type TicketRoute } from "@/components/menu/ticket-route";
import { draftsToVariants, toDrafts, VariantsEditor, type VariantDraft } from "@/components/menu/variants-editor";
import {
  useStations,
  useUpdateMenuItem,
  useUploadItemImage,
  type MenuCategory,
  type MenuItem,
} from "@/hooks/use-menu";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { StockTrackingSection } from "@/components/menu/stock-tracking-section";
import { useSettings } from "@/hooks/use-settings";
import { ApiError } from "@/lib/api";

// Mounted only while a specific item is being edited (see MenuPage), keyed
// by item.id — same pattern as EditRoleDialog/EditCategoryDialog.
export function EditItemDialog({
  branchId,
  item,
  categories,
  onClose,
}: {
  branchId: string | null;
  item: MenuItem;
  categories: MenuCategory[];
  onClose: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [takeawayCharge, setTakeawayCharge] = useState(item.takeawayCharge != null ? String(Number(item.takeawayCharge)) : "");
  const [description, setDescription] = useState(item.description ?? "");
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [stationId, setStationId] = useState(item.stationId ?? "");
  const [addOns, setAddOns] = useState<string[]>(() => item.modifierGroups.map((g) => g.modifierGroup.id));
  const [price, setPrice] = useState(item.price);
  const [halfPrice, setHalfPrice] = useState(item.halfPrice ?? "");
  const [variants, setVariants] = useState<VariantDraft[]>(() => toDrafts(item.variants));
  const hasVariants = variants.length > 0;
  const [taxRatePercent, setTaxRatePercent] = useState(item.taxRatePercent);
  const [isJain, setIsJain] = useState(item.isJain ?? false);
  const [isVeg, setIsVeg] = useState(item.isVeg);
  const [ticketRoute, setTicketRoute] = useState<TicketRoute>(routeOf(item.sendToKitchen, item.counterSlip));
  const [imageUrl, setImageUrl] = useState<string | undefined>(item.imageUrl ?? undefined);
  const [imagePreview, setImagePreview] = useState<string | undefined>(item.imageUrl ?? undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: stations } = useStations(branchId);
  const { data: settings } = useSettings(branchId);
  const { data: me } = useCurrentUser();
  const updateItem = useUpdateMenuItem(branchId);
  const uploadImage = useUploadItemImage();
  const priceLabel =
    settings?.branch.taxMode === "EXCLUSIVE" ? "Price (excl. tax)" : "Price (incl. tax)";

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImagePreview(URL.createObjectURL(file));
    uploadImage.mutate(file, {
      onSuccess: (res) => setImageUrl(res.url),
      onError: (err) => {
        toast.error(err instanceof ApiError ? err.message : "Could not upload image");
        setImagePreview(item.imageUrl ?? undefined);
      },
    });
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) {
      toast.error("Choose a category");
      return;
    }
    const v = draftsToVariants(variants);
    if ("error" in v) {
      toast.error(v.error);
      return;
    }
    updateItem.mutate(
      {
        id: item.id,
        dto: {
          name,
          description: description.trim(),
          categoryId,
          stationId: stationId || undefined,
          price: v.variants.length ? v.variants[0].price : Number(price),
          halfPrice: v.variants.length || halfPrice.trim() === "" ? null : Number(halfPrice),
          variants: v.variants,
          taxRatePercent: Number(taxRatePercent),
          isVeg,
          isJain,
          ...routeFields(ticketRoute),
          takeawayCharge: takeawayCharge.trim() === "" ? null : Number(takeawayCharge),
          modifierGroupIds: addOns,
          imageUrl,
        },
      },
      {
        onSuccess: () => {
          toast.success(`"${name}" updated`);
          onClose();
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not update item"),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Edit menu item</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label>Photo</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={onFileChange}
            />
            {imagePreview ? (
              <div className="relative h-28 w-28 overflow-hidden rounded-lg border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob/uploaded preview, not a Next-optimizable remote asset */}
                <img src={imagePreview} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl(undefined);
                    setImagePreview(undefined);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/80 text-foreground"
                  aria-label="Remove photo"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                {uploadImage.isPending && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/60 text-xs">
                    Uploading…
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-28 w-28 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary"
              >
                <ImagePlus className="h-5 w-5" />
                <span className="text-xs">Add photo</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="item-edit-name">Name</Label>
            <Input
              id="item-edit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Margherita Pizza"
              required
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="item-edit-description">Description (optional)</Label>
            <Textarea
              id="item-edit-description"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Fresh mozzarella, basil and tomato on a thin crust"
            />
            <p className="text-xs text-muted-foreground">Shown under the item on the QR menu and online ordering.</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={(v) => setCategoryId(v ?? "")}>
              <SelectTrigger>
                <SelectValue placeholder="Select category">
                  {(value: string | null) => categories.find((c) => c.id === value)?.name ?? "Select category"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {hasVariants ? (
              <div className="flex flex-col gap-2">
                <Label>Price</Label>
                <p className="flex h-9 items-center text-sm text-muted-foreground">Set for each variant below</p>
              </div>
            ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-price">{priceLabel}</Label>
              <Input
                id="edit-price"
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required={!hasVariants}
              />
            </div>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-tax">Tax rate %</Label>
              <Input
                id="edit-tax"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                required
              />
            </div>
          </div>

          {!hasVariants && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-half">Half portion price (optional)</Label>
            <Input
              id="edit-half"
              type="number"
              min="0"
              step="0.01"
              value={halfPrice}
              onChange={(e) => setHalfPrice(e.target.value)}
              placeholder="Leave empty if there is no half/full choice"
            />
            <p className="text-xs text-muted-foreground">
              When set, the POS asks Half / Full / Custom. The price above is the Full portion.
            </p>
          </div>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="item-edit-takeaway">Takeaway charge (optional)</Label>
            <Input
              id="item-edit-takeaway"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={takeawayCharge}
              onChange={(e) => setTakeawayCharge(e.target.value)}
              placeholder="Empty = use the category's charge"
            />
            <p className="text-xs text-muted-foreground">Per unit on takeaway bills. Enter 0 for no charge on this item.</p>
          </div>

          <VariantsEditor idPrefix="edit" value={variants} onChange={setVariants} />

          <div className="flex flex-col gap-2">
            <Label>Kitchen station</Label>
            <Select value={stationId} onValueChange={(v) => setStationId(v ?? "")}>
              <SelectTrigger>
                <SelectValue placeholder="None">
                  {(value: string | null) => stations?.find((st) => st.id === value)?.name ?? "None"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {stations?.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="edit-is-veg" className="cursor-pointer">
              Vegetarian
            </Label>
            <Switch id="edit-is-veg" checked={isVeg} onCheckedChange={setIsVeg} />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="edit-is-jain" className="flex cursor-pointer flex-col items-start gap-0.5">
              <span className="flex items-center gap-1.5">Jain available <JainBadge /></span>
              <span className="text-xs font-normal text-muted-foreground">Shows a Jain badge on the POS and the QR menu. Variants or add-on options named &ldquo;Jain&rdquo; show it automatically.</span>
            </Label>
            <Switch id="edit-is-jain" checked={isJain} onCheckedChange={setIsJain} />
          </div>

          <TicketRouteField idPrefix="edit" value={ticketRoute} onChange={setTicketRoute} />

          {branchId && <ItemAddOnsField branchId={branchId} value={addOns} onChange={setAddOns} />}

          <DialogFooter>
            <Button type="submit" disabled={updateItem.isPending || uploadImage.isPending}>
              {updateItem.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
        {hasPermission(me?.user, "inventory.manage") && (
          <StockTrackingSection branchId={branchId} itemId={item.id} isCombo={item.isCombo} />
        )}
      </DialogContent>
    </Dialog>
  );
}
