"use client";

import { T, tr } from "@/lib/i18n/context";

import { ExternalLink, Pencil, Phone, Plus, Save, Trash2, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { VENDOR_CATEGORIES, type VendorDto } from "@nodedr-restaurant/types";
import { Bi, EmptyState, KitchenHeader, useBi } from "@/components/kitchen/kit";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { NATIVE_SELECT } from "@/components/sop/ltext-field";
import { PhotoList } from "@/components/sop/sop-editor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useKitchenCan } from "@/hooks/use-kitchen-access";
import { useBranch } from "@/hooks/use-branch";
import { useKitchenActions, useVendors, type VendorRow } from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { BRAND, VENDOR_LABEL } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

/** A contact card file, so "Save to contacts" works on any phone. */
function vcard(v: VendorRow) {
  const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`);
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${esc(v.contactPerson ? `${v.contactPerson} (${v.name})` : v.name)}`, `ORG:${esc(v.name)}`];
  if (v.phone) lines.push(`TEL;TYPE=CELL:${v.phone}`);
  if (v.altPhone) lines.push(`TEL;TYPE=WORK:${v.altPhone}`);
  if (v.website) lines.push(`URL:${v.website}`);
  if (v.notes) lines.push(`NOTE:${esc(v.notes)}`);
  lines.push("END:VCARD");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/vcard" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${v.name.replace(/[^\w]+/g, "-")}.vcf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function VendorDialog({ vendor, onClose }: { vendor?: VendorRow; onClose: () => void }) {
  const { branchId } = useBranch();
  const { saveVendor } = useKitchenActions(branchId);
  const [f, setF] = useState<VendorDto>({
    category: vendor?.category ?? "GROCERIES",
    name: vendor?.name ?? "",
    contactPerson: vendor?.contactPerson ?? "",
    phone: vendor?.phone ?? "",
    altPhone: vendor?.altPhone ?? "",
    website: vendor?.website ?? "",
    notes: vendor?.notes ?? "",
    photoUrl: vendor?.photoUrl ?? null,
  });
  const set = (k: keyof VendorDto) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{vendor ? "Edit vendor" : "New vendor"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <T s={"Category"} />
            <select className={NATIVE_SELECT} value={f.category} onChange={set("category")}>
              {VENDOR_CATEGORIES.map((c) => <option key={c} value={c}>{VENDOR_LABEL[c].en}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1.5"><Label htmlFor="v-name"><T s={"Business name"} /></Label><Input id="v-name" value={f.name} onChange={set("name")} placeholder={tr("Sai Vegetables")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="v-person"><T s={"Contact person"} /></Label><Input id="v-person" value={f.contactPerson} onChange={set("contactPerson")} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5"><Label htmlFor="v-phone"><T s={"Phone"} /></Label><Input id="v-phone" inputMode="tel" value={f.phone} onChange={set("phone")} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="v-alt"><T s={"Other phone"} /></Label><Input id="v-alt" inputMode="tel" value={f.altPhone} onChange={set("altPhone")} /></div>
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="v-web"><T s={"Website"} /></Label><Input id="v-web" value={f.website} onChange={set("website")} placeholder="https://" /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="v-notes"><T s={"Notes"} /></Label><Textarea id="v-notes" rows={2} value={f.notes} onChange={set("notes")} placeholder={tr("Delivers Mon/Thu before 10 AM")} /></div>
          <PhotoList label={tr("Photo (card, shop)")} photos={f.photoUrl ? [f.photoUrl] : []} onChange={(p) => setF({ ...f, photoUrl: p[p.length - 1] ?? null })} max={1} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button className="gap-1.5" disabled={saveVendor.isPending || !f.name.trim()} onClick={() => saveVendor.mutate({ id: vendor?.id, dto: f }, { onSuccess: () => { toast.success(tr("Saved")); onClose(); }, onError: (e) => toast.error(errMsg(e)) })}><Save className="h-4 w-4" />{" "}<T s={"Save"} /></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function DirectoryPage() {
  const can = useKitchenCan();
  const manager = can("directory.add");
  const { branchId } = useBranch();
  const { data, isLoading } = useVendors();
  const { deleteVendor } = useKitchenActions(branchId);
  const { main } = useBi();
  const [editing, setEditing] = useState<VendorRow | "new" | null>(null);
  const [cat, setCat] = useState<string>("");
  const groups = useMemo(() => {
    const by = new Map<string, VendorRow[]>();
    for (const v of data ?? []) if (!cat || v.category === cat) by.set(v.category, [...(by.get(v.category) ?? []), v]);
    return VENDOR_CATEGORIES.filter((c) => by.has(c)).map((c) => [c, by.get(c)!] as const);
  }, [data, cat]);
  const used = new Set((data ?? []).map((v) => v.category));

  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader back={{ href: "/sop", label: "Back to Kitchen" }} eyebrow="Kitchen" title={{ en: "Directory", hi: "डायरेक्टरी", gu: "ડિરેક્ટરી", mr: "निर्देशिका" }}
        sub={{ en: "Vendors and service people — tap to call", hi: "वेंडर — टैप करके कॉल करें", gu: "વિક્રેતાઓ અને સેવા લોકો — કૉલ કરવા માટે ટેપ કરો", mr: "विक्रेते आणि सेवा करणारे लोक — कॉल करण्यासाठी टॅप करा" }}
        icon="directory"
        actions={manager ? <><Button size="sm" className={cn("gap-1.5", BRAND)} onClick={() => setEditing("new")}><Plus className="h-4 w-4" />{" "}<T s={"New vendor"} /></Button>{can("tools.import") && <ExcelButton scope="directory" />}</> : undefined} />
      {used.size > 1 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button type="button" onClick={() => setCat("")} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs font-semibold", !cat ? "border-[#AD4670] bg-[#AD4670] text-white" : "border-border bg-secondary text-muted-foreground")}><T s={"All"} /></button>
          {VENDOR_CATEGORIES.filter((c) => used.has(c)).map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs font-semibold", cat === c ? "border-[#AD4670] bg-[#AD4670] text-white" : "border-border bg-secondary text-muted-foreground")}>{main(VENDOR_LABEL[c])}</button>
          ))}
        </div>
      )}
      {isLoading ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : !data?.length ? (
        <EmptyState title={tr("No vendors yet")} sub={manager ? "Add the people you call: groceries, vegetables, gas, repairs, pest control…" : "Your manager hasn't added any vendors yet."} />
      ) : (
        groups.map(([c, rows]) => (
          <section key={c} className="flex flex-col gap-2">
            <h2 className="text-sm font-bold"><Bi t={VENDOR_LABEL[c]} subClassName="text-xs" /></h2>
            {rows.map((v) => (
              <div key={v.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                {v.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.photoUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#E8F0F6] text-lg font-bold text-[#4A7FA6] dark:bg-[#17283a]">{v.name[0]?.toUpperCase()}</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{v.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{[v.contactPerson, v.phone, v.notes].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {v.phone && <a href={`tel:${v.phone}`} aria-label={`Call ${v.name}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3D8B49] text-white"><Phone className="h-4 w-4" /></a>}
                  <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Save ${v.name} to contacts`} onClick={() => vcard(v)}><UserPlus className="h-4 w-4" /></Button>
                  {v.website && <a href={v.website} target="_blank" rel="noopener noreferrer" aria-label={`${v.name} website`} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-secondary"><ExternalLink className="h-4 w-4" /></a>}
                  {(can("directory.edit") || can("directory.delete")) && (
                    <>
                      {can("directory.edit") && <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Edit ${v.name}`} onClick={() => setEditing(v)}><Pencil className="h-4 w-4" /></Button>}
                      {can("directory.delete") && <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" aria-label={`Delete ${v.name}`} onClick={() => confirm(`Delete ${v.name}?`) && deleteVendor.mutate(v.id)}><Trash2 className="h-4 w-4" /></Button>}
                    </>
                  )}
                </div>
              </div>
            ))}
          </section>
        ))
      )}
      {editing && <VendorDialog vendor={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
