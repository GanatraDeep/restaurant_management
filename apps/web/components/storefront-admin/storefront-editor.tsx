"use client";

import type { StorefrontSettingsDto } from "@nodedr-restaurant/types";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  ImageUp,
  LayoutTemplate,
  Link2,
  Monitor,
  Palette,
  Rows3,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Type,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { TemplateThumb } from "@/components/storefront/template-thumb";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  checkSlug,
  type StorefrontData,
  type StorefrontRow,
  useSaveStorefront,
  useSaveStorefrontBranch,
  useUploadStorefrontImage,
} from "@/hooks/use-storefront";
import { rupees, useWallet } from "@/hooks/use-wallet";
import { api, ApiError } from "@/lib/api";
import type { StoreMenu } from "@/lib/storefront/store";
import {
  FONT_LABELS,
  type FontKey,
  getTemplate,
  type MenuLayout,
  normaliseSections,
  SECTION_LABELS,
  TEMPLATES,
} from "@/lib/storefront/templates";

type Theme = {
  primary?: string;
  accent?: string;
  background?: string;
  text?: string;
  font?: string;
  radius?: number;
  menuLayout?: MenuLayout;
  dark?: boolean;
};

type Draft = Omit<StorefrontRow, "theme" | "sections" | "published"> & {
  theme: Theme;
  sections: { id: string; visible: boolean }[];
};

const TEXT_FIELDS = [
  "tagline",
  "about",
  "bannerUrl",
  "bannerTitle",
  "bannerSubtitle",
  "announcement",
  "instagram",
  "facebook",
  "whatsapp",
  "contactPhone",
  "contactEmail",
  "seoTitle",
  "seoDescription",
] as const;

function toDraft(s: StorefrontRow): Draft {
  return {
    ...s,
    theme: (s.theme ?? {}) as Theme,
    sections: normaliseSections(s.sections),
    featuredItemIds: s.featuredItemIds ?? [],
  };
}

function toDto(d: Draft): StorefrontSettingsDto {
  const dto: StorefrontSettingsDto = {
    template: d.template,
    theme: d.theme,
    sections: d.sections as StorefrontSettingsDto["sections"],
    featuredItemIds: d.featuredItemIds,
  };
  for (const k of TEXT_FIELDS) {
    const v = d[k];
    dto[k] = typeof v === "string" && v.trim() ? v.trim() : null;
  }
  return dto;
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-sm">{label}</Label>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

function ColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (v: string | undefined) => void;
}) {
  const shown = value ?? fallback;
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-md border border-input bg-transparent p-1"
          aria-label={label}
        />
        <Input
          value={shown}
          onChange={(e) =>
            /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) &&
            onChange(e.target.value)
          }
          className="w-28 font-mono text-xs"
        />
        {value && (
          <button
            type="button"
            className="text-xs text-muted-foreground underline"
            onClick={() => onChange(undefined)}
          >
            Reset
          </button>
        )}
      </div>
    </Field>
  );
}

const EDITOR_TABS = [
  { value: "template", label: "Template", icon: LayoutTemplate },
  { value: "brand", label: "Branding", icon: Palette },
  { value: "content", label: "Content", icon: Type },
  { value: "sections", label: "Sections", icon: Rows3 },
  { value: "ordering", label: "Ordering", icon: ShoppingBag },
  { value: "link", label: "Link & SEO", icon: Link2 },
] as const;

export function StorefrontEditor({
  data,
  origin,
}: {
  data: StorefrontData;
  origin: string;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(data.storefront));
  const [dirty, setDirty] = useState(false);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [previewKey, setPreviewKey] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const save = useSaveStorefront();
  const upload = useUploadStorefrontImage();
  const template = getTemplate(draft.template);

  const update = useCallback((patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  }, []);
  const setTheme = (patch: Partial<Theme>) => {
    const next = { ...draft.theme, ...patch };
    for (const k of Object.keys(next) as (keyof Theme)[])
      if (next[k] === undefined) delete next[k];
    update({ theme: next });
  };

  // Live preview: send the unsaved draft to the preview frame.
  const postDraft = useCallback(() => {
    frame.current?.contentWindow?.postMessage(
      {
        type: "storefront-draft",
        storefront: { ...toDto(draft), template: draft.template },
      },
      window.location.origin,
    );
  }, [draft]);
  useEffect(() => {
    postDraft();
  }, [postDraft]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (
        e.origin === window.location.origin &&
        e.data?.type === "storefront-preview-ready"
      )
        postDraft();
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [postDraft]);

  const menu = useQuery({
    queryKey: ["storefront", "preview-menu", data.branches[0]?.id],
    queryFn: () =>
      api.get<StoreMenu>(`/storefront/preview/menu/${data.branches[0].id}`),
    enabled: !!data.branches[0],
  });
  const allItems = useMemo(
    () => (menu.data?.categories ?? []).flatMap((c) => c.items),
    [menu.data],
  );

  const onSave = () =>
    save.mutate(toDto(draft), {
      onSuccess: () => {
        setDirty(false);
        setPreviewKey((k) => k + 1);
        toast.success("Store saved");
      },
      onError: (e) =>
        toast.error(e instanceof ApiError ? e.message : "Could not save"),
    });

  const onUpload = (file: File | undefined) => {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: ({ url }) => update({ bannerUrl: url }),
      onError: (e) =>
        toast.error(e instanceof ApiError ? e.message : "Upload failed"),
    });
  };

  const moveSection = (i: number, dir: -1 | 1) => {
    const list = [...draft.sections];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    update({ sections: list });
  };

  const text = (k: (typeof TEXT_FIELDS)[number]) => ({
    value: draft[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      update({ [k]: e.target.value }),
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Tabs defaultValue="template">
          <div className="sticky top-0 z-20 -mx-1 flex flex-col gap-2 bg-background/95 px-1 pt-1 pb-2 backdrop-blur">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">
                Customise your store
              </h2>
            </div>
            <TabsList className="h-auto! w-full justify-start gap-1 rounded-xl border border-border bg-card p-1 shadow-sm">
              {EDITOR_TABS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-10 min-w-max flex-none gap-1.5 rounded-lg px-3! text-foreground/70 data-active:bg-primary! data-active:text-primary-foreground! data-active:shadow-sm dark:data-active:border-transparent"
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="template" className="pt-3">
            <p className="mb-3 text-sm text-muted-foreground">
              Pick a starting look made for your kind of restaurant. Your menu,
              outlets and delivery zones fill in automatically. You can change
              colours and text after.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TEMPLATES.map((t) => {
                const on = draft.template === t.id;
                return (
                  <Card
                    key={t.id}
                    className={`overflow-hidden p-0 transition ${on ? "ring-2 ring-primary" : "hover:ring-1 hover:ring-border"}`}
                  >
                    <button
                      type="button"
                      className="block w-full text-left"
                      onClick={() => update({ template: t.id })}
                    >
                      <TemplateThumb id={t.id} />
                      <div className="flex flex-col gap-0.5 p-3">
                        <span className="font-medium text-foreground">
                          {t.name}{" "}
                          {on && (
                            <span className="text-xs text-primary">
                              · selected
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {t.bestFor}
                        </span>
                      </div>
                    </button>
                    <div className="px-3 pb-3">
                      <Link
                        href={`/s/demo/${t.id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground underline"
                      >
                        Open demo <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="brand" className="pt-3">
            <Card className="flex flex-col gap-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <ColorField
                  label="Brand colour"
                  value={draft.theme.primary}
                  fallback={template.theme.primary}
                  onChange={(v) => setTheme({ primary: v })}
                />
                <ColorField
                  label="Accent"
                  value={draft.theme.accent}
                  fallback={template.theme.accent}
                  onChange={(v) => setTheme({ accent: v })}
                />
                <ColorField
                  label="Page background"
                  value={draft.theme.background}
                  fallback={template.theme.background}
                  onChange={(v) => setTheme({ background: v })}
                />
                <ColorField
                  label="Text"
                  value={draft.theme.text}
                  fallback={template.theme.text}
                  onChange={(v) => setTheme({ text: v })}
                />
              </div>
              <Field label="Font">
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(FONT_LABELS) as FontKey[]).map((f) => {
                    const on = (draft.theme.font ?? template.theme.font) === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setTheme({ font: f })}
                        className={`rounded-full border px-3 py-1 text-sm ${on ? "border-primary bg-primary/10" : "border-border text-muted-foreground"}`}
                      >
                        {FONT_LABELS[f]}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={`Corner roundness: ${draft.theme.radius ?? template.theme.radius}px`}
                >
                  <input
                    type="range"
                    min={0}
                    max={28}
                    value={draft.theme.radius ?? template.theme.radius}
                    onChange={(e) =>
                      setTheme({ radius: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label="Menu layout">
                  <div className="inline-flex w-fit flex-wrap rounded-lg bg-muted p-[3px]">
                    {(
                      ["grid", "list", "compact", "magazine"] as MenuLayout[]
                    ).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTheme({ menuLayout: m })}
                        className={`rounded-md px-3 py-1 text-sm capitalize ${
                          (draft.theme.menuLayout ?? template.menuLayout) === m
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={draft.theme.dark ?? template.theme.dark}
                  onCheckedChange={(v) => setTheme({ dark: v })}
                />
                Dark page style
              </label>
              {Object.keys(draft.theme).length > 0 && (
                <button
                  type="button"
                  className="w-fit text-sm text-muted-foreground underline"
                  onClick={() => update({ theme: {} })}
                >
                  Reset to {template.name} defaults
                </button>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="content" className="pt-3">
            <Card className="flex flex-col gap-4 p-5">
              <Field
                label="Banner photo"
                hint="Landscape photo, 1600×900 (16:9) or larger. It is shown whole — on phones above your headline, on computers with the headline over its lower part — so keep the food in the middle and the bottom third calm. Without one the template's artwork is used."
              >
                <div className="flex flex-wrap items-center gap-3">
                  {draft.bannerUrl ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={draft.bannerUrl}
                        alt=""
                        className="h-20 w-36 rounded-md object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => update({ bannerUrl: null })}
                        className="absolute -top-2 -right-2 rounded-full bg-background p-0.5 shadow"
                        aria-label="Remove banner"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input px-3 py-2 text-sm hover:bg-muted">
                    <ImageUp className="h-4 w-4" />
                    {upload.isPending ? "Uploading…" : "Upload photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => onUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Banner headline">
                  <Input
                    {...text("bannerTitle")}
                    maxLength={80}
                    placeholder={template.demo.bannerTitle}
                  />
                </Field>
                <Field label="Banner sub-heading">
                  <Input
                    {...text("bannerSubtitle")}
                    maxLength={160}
                    placeholder={template.demo.bannerSubtitle}
                  />
                </Field>
                <Field label="Tagline" hint="Under your name in the header">
                  <Input
                    {...text("tagline")}
                    maxLength={120}
                    placeholder={template.demo.tagline}
                  />
                </Field>
                <Field label="Announcement bar" hint="Leave empty to hide">
                  <Input
                    {...text("announcement")}
                    maxLength={160}
                    placeholder={template.demo.announcement}
                  />
                </Field>
              </div>
              <Field label="About us">
                <Textarea
                  {...text("about")}
                  rows={4}
                  maxLength={1500}
                  placeholder={template.demo.about}
                />
              </Field>
              <Field
                label="Featured dishes"
                hint="Up to 12, shown near the top. Tap to add or remove."
              >
                <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                  {allItems.length === 0 && (
                    <span className="text-xs text-muted-foreground">
                      Your menu items appear here.
                    </span>
                  )}
                  {allItems.map((it) => {
                    const on = draft.featuredItemIds.includes(it.id);
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() =>
                          update({
                            featuredItemIds: on
                              ? draft.featuredItemIds.filter((x) => x !== it.id)
                              : [...draft.featuredItemIds, it.id].slice(0, 12),
                          })
                        }
                        className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"}`}
                      >
                        {it.name}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone">
                  <Input {...text("contactPhone")} maxLength={20} />
                </Field>
                <Field label="WhatsApp number">
                  <Input
                    {...text("whatsapp")}
                    maxLength={20}
                    placeholder="91XXXXXXXXXX"
                  />
                </Field>
                <Field label="Email">
                  <Input {...text("contactEmail")} maxLength={120} />
                </Field>
                <Field label="Instagram">
                  <Input
                    {...text("instagram")}
                    maxLength={200}
                    placeholder="https://instagram.com/…"
                  />
                </Field>
                <Field label="Facebook">
                  <Input
                    {...text("facebook")}
                    maxLength={200}
                    placeholder="https://facebook.com/…"
                  />
                </Field>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="sections" className="pt-3">
            <Card className="divide-y divide-border p-0">
              {draft.sections.map((s, i) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
                >
                  <span
                    className={
                      s.visible
                        ? "text-foreground"
                        : "text-muted-foreground line-through"
                    }
                  >
                    {SECTION_LABELS[s.id] ?? s.id}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => moveSection(i, -1)}
                      disabled={i === 0}
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => moveSection(i, 1)}
                      disabled={i === draft.sections.length - 1}
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={s.visible ? "Hide" : "Show"}
                      disabled={s.id === "menu"}
                      onClick={() =>
                        update({
                          sections: draft.sections.map((x) =>
                            x.id === s.id ? { ...x, visible: !x.visible } : x,
                          ),
                        })
                      }
                    >
                      {s.visible ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          </TabsContent>

          <TabsContent value="ordering" className="pt-3">
            <OrderingPanel data={data} />
          </TabsContent>

          <TabsContent value="link" className="pt-3">
            <LinkPanel data={data} origin={origin} />
            <Card className="mt-4 flex flex-col gap-4 p-5">
              <h2 className="text-base font-medium">
                Search &amp; link previews
              </h2>
              <Field
                label="Page title"
                hint="Shown in Google and when the link is shared on WhatsApp"
              >
                <Input
                  {...text("seoTitle")}
                  maxLength={70}
                  placeholder={`${data.restaurantName} — Order online`}
                />
              </Field>
              <Field label="Description">
                <Textarea
                  {...text("seoDescription")}
                  rows={2}
                  maxLength={170}
                />
              </Field>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-3 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
          {dirty && (
            <span className="text-sm text-muted-foreground">
              Unsaved changes
            </span>
          )}
          <Button
            variant="outline"
            disabled={!dirty || save.isPending}
            onClick={() => {
              setDraft(toDraft(data.storefront));
              setDirty(false);
            }}
          >
            Discard
          </Button>
          <Button onClick={onSave} disabled={!dirty || save.isPending}>
            {save.isPending ? "Saving…" : "Save design"}
          </Button>
        </div>
      </div>

      <div className="hidden xl:block">
        <div className="sticky top-4 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Live preview
            </span>
            <div className="inline-flex rounded-lg bg-muted p-[3px]">
              {(["mobile", "desktop"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDevice(d)}
                  aria-label={d}
                  className={`rounded-md px-2 py-1 ${device === d ? "bg-background shadow-sm" : "text-muted-foreground"}`}
                >
                  {d === "mobile" ? (
                    <Smartphone className="h-4 w-4" />
                  ) : (
                    <Monitor className="h-4 w-4" />
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-muted shadow-sm">
            {device === "mobile" ? (
              <iframe
                key={`m-${previewKey}`}
                ref={frame}
                src="/storefront-preview"
                title="Store preview"
                className="mx-auto block h-[760px] w-[390px] max-w-full bg-white"
              />
            ) : (
              <div className="relative h-[760px] w-full overflow-hidden">
                <iframe
                  key={`d-${previewKey}`}
                  ref={frame}
                  src="/storefront-preview"
                  title="Store preview"
                  className="absolute top-0 left-0 h-[1520px] w-[1280px] origin-top-left bg-white"
                  style={{ transform: "scale(0.34375)" }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderingPanel({ data }: { data: StorefrontData }) {
  const saveBranch = useSaveStorefrontBranch();
  const set = (
    id: string,
    dto: Parameters<typeof saveBranch.mutate>[0]["dto"],
  ) =>
    saveBranch.mutate(
      { id, dto },
      {
        onSuccess: () => toast.success("Saved"),
        onError: (e) =>
          toast.error(e instanceof ApiError ? e.message : "Could not save"),
      },
    );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Per outlet: what guests can order online and how they pay. Orders land
        in your POS like other online orders, waiting for you to accept.
      </p>
      {data.branches.map((b) => (
        <Card key={b.id} className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-medium text-foreground">{b.name}</div>
              <div className="text-xs text-muted-foreground">
                {b.address ?? "No address set"}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={b.storefrontListed}
                onCheckedChange={(v) => set(b.id, { storefrontListed: v })}
              />
              Show on store
            </label>
          </div>
          {b.storefrontListed && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label>Order types</Label>
                <div className="inline-flex w-fit rounded-lg bg-muted p-[3px]">
                  {(
                    [
                      ["both", "Delivery + takeaway", true, true],
                      ["delivery", "Delivery only", true, false],
                      ["takeaway", "Takeaway only", false, true],
                    ] as const
                  ).map(([k, label, d, t]) => {
                    const on =
                      b.storefrontDelivery === d && b.storefrontTakeaway === t;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() =>
                          set(b.id, {
                            storefrontDelivery: d,
                            storefrontTakeaway: t,
                          })
                        }
                        className={`rounded-md px-3 py-1.5 text-sm ${on ? "bg-background font-medium shadow-sm" : "text-muted-foreground"}`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                {b.storefrontDelivery && b.deliveryZones === 0 && (
                  <span className="text-xs text-amber-700 dark:text-amber-300">
                    No delivery zones yet — add them under Delivery so guests
                    can check their pincode.
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Payment</Label>
                <div className="inline-flex w-fit flex-wrap rounded-lg bg-muted p-[3px]">
                  {(
                    [
                      ["PAY_FIRST", "Pay online first"],
                      ["COD", "Cash / pay on delivery only"],
                      ["BOTH", "Guest chooses"],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => set(b.id, { storefrontPayMode: k })}
                      className={`rounded-md px-3 py-1.5 text-sm ${b.storefrontPayMode === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {b.storefrontPayMode !== "COD" && !data.hasUpi && (
                  <span className="text-xs text-amber-700 dark:text-amber-300">
                    Add your UPI ID in Settings to take payment online. Until
                    then guests can only pay on delivery.
                  </span>
                )}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={b.storefrontPaused}
                  onCheckedChange={(v) => set(b.id, { storefrontPaused: v })}
                />
                Pause online orders for now (busy / closed early)
              </label>
              <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Switch
                    checked={b.storefrontBookings}
                    onCheckedChange={(v) =>
                      set(b.id, { storefrontBookings: v })
                    }
                  />
                  Take table bookings on the website
                </label>
                <p className="text-xs text-muted-foreground">
                  Guests pick a day, time and party size. Requests land in
                  Reservations marked Online, with an alert to your staff.
                  Times follow this outlet&apos;s opening hours. To skip
                  the accept step, turn on auto-confirm for bookings in
                  Settings.
                </p>
                {b.storefrontBookings && (
                  <Input
                    key={b.storefrontBookingNote ?? ""}
                    defaultValue={b.storefrontBookingNote ?? ""}
                    maxLength={160}
                    placeholder="Note for guests, e.g. Tables are held for 15 minutes"
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v !== (b.storefrontBookingNote ?? ""))
                        set(b.id, { storefrontBookingNote: v || null });
                    }}
                  />
                )}
                {b.storefrontBookings && (
                  <>
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <Switch
                        checked={b.storefrontTablePicker}
                        onCheckedChange={(v) =>
                          set(b.id, { storefrontTablePicker: v })
                        }
                      />
                      Let guests pick their table on the floor plan
                    </label>
                    <p className="-mt-1 text-xs text-muted-foreground">
                      Shows your floor layout from Tables. Booked tables and
                      ones that don&apos;t suit the party size are greyed out.
                    </p>
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <Switch
                        checked={b.storefrontBookingWhatsApp}
                        onCheckedChange={(v) =>
                          set(b.id, { storefrontBookingWhatsApp: v })
                        }
                      />
                      WhatsApp guests when a booking is confirmed
                    </label>
                    <BookingWhatsAppHint />
                  </>
                )}
              </div>
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

/** Price and balance for booking WhatsApps, from the WhatsApp wallet. */
function BookingWhatsAppHint() {
  const wallet = useWallet();
  const w = wallet.data;
  return (
    <p className="-mt-1 text-xs text-muted-foreground">
      {w && !w.available
        ? "WhatsApp messages aren't set up on this server yet."
        : `Sent from Rasoi OS's WhatsApp number${w ? ` at ${rupees(w.bookingPriceMinor)} per message` : ""}, charged from your WhatsApp wallet${w ? ` (balance ${rupees(w.balanceMinor)})` : ""}. A guest whose request you decline is told too. No message goes out when the wallet is empty. `}
      <Link href="/settings/whatsapp" className="underline">
        Top up
      </Link>
    </p>
  );
}

function LinkPanel({ data, origin }: { data: StorefrontData; origin: string }) {
  const save = useSaveStorefront();
  const [slug, setSlug] = useState(data.slug);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (slug === data.slug) return;
    const t = setTimeout(async () => {
      try {
        const r = await checkSlug(slug);
        setStatus(
          r.available
            ? { ok: true, text: "Available" }
            : { ok: false, text: r.reason ?? "Not available" },
        );
      } catch {
        setStatus(null);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [slug, data.slug]);

  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="text-base font-medium">Your store link</h2>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{origin}/s/</span>
        <Input
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            setStatus(null);
          }}
          className="w-56"
          maxLength={40}
        />
        <Button
          variant="outline"
          disabled={
            slug === data.slug || status?.ok === false || save.isPending
          }
          onClick={() =>
            save.mutate(
              { slug },
              {
                onSuccess: () =>
                  toast.success("Link updated. Old links stop working."),
                onError: (e) =>
                  toast.error(
                    e instanceof ApiError ? e.message : "Could not change link",
                  ),
              },
            )
          }
        >
          Change link
        </Button>
      </div>
      {status && slug !== data.slug && (
        <span
          className={`text-xs ${status.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}`}
        >
          {status.text}
        </span>
      )}
      <p className="text-xs text-muted-foreground">
        Custom domains (like order.yourcafe.com) are coming later.
      </p>
    </Card>
  );
}
