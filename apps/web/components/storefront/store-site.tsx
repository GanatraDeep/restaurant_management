"use client";

import { FoodIcon } from "./food-icon";
import type { FoodIconKey } from "@/lib/storefront/food-icons";
import {
  Banknote,
  Bike,
  Check,
  Clock,
  Crown,
  Facebook,
  Gift,
  Instagram,
  CalendarCheck,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  User,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { PublicMenuItem } from "@/components/order/guest-types";
import { formatCurrency } from "@/lib/format";
import {
  cartTotals,
  offerText,
  qtyOfItem,
  type StoreBranch,
  type StoreCartLine,
  type StoreInfo,
  type StoreMenu,
} from "@/lib/storefront/store";
import {
  getTemplate,
  normaliseSections,
  resolveTheme,
  type CardStyle,
  type MenuLayout,
  type StoreTemplate,
  type ThemeOverrides,
} from "@/lib/storefront/templates";
import { cn } from "@/lib/utils";
import { DishImage, SfButton, ThemeScope, VegMark } from "./store-ui";

export interface StoreSiteProps {
  info: StoreInfo;
  menu: StoreMenu | undefined;
  menuLoading?: boolean;
  branchId: string;
  onBranchChange: (id: string) => void;
  cart: StoreCartLine[];
  onAdd: (item: PublicMenuItem) => void;
  onDecrement: (menuItemId: string) => void;
  onOpenCart: () => void;
  onOpenAccount: () => void;
  signedInName?: string | null;
  icons?: Record<string, FoodIconKey>;
  /** A banner shown above the header (e.g. "Demo template"). */
  topBar?: React.ReactNode;
  /** Opens "Book a table"; set when an outlet takes bookings online. */
  onBook?: () => void;
}

const cardClass = (style: CardStyle) =>
  cn(
    "overflow-hidden rounded-[var(--sf-radius)] bg-[var(--sf-surface)]",
    style === "soft" && "shadow-[0_6px_24px_-12px_rgba(0,0,0,.25)]",
    style === "outline" && "border border-[var(--sf-border)]",
    style === "flat" && "bg-[var(--sf-soft)]",
    style === "elevated" && "shadow-[0_10px_30px_-10px_rgba(0,0,0,.35)] ring-1 ring-[var(--sf-border)]",
  );

function hoursText(b: StoreBranch) {
  if (b.paused) return "Not taking online orders right now";
  if (!b.hoursKnown) return "Open now";
  if (!b.open) return b.todayHours ? `Closed now · opens ${b.todayHours.open}` : "Closed today";
  return b.todayHours ? `Open now · till ${b.todayHours.close}` : "Open now";
}

export function StoreSite(props: StoreSiteProps) {
  const { info, branchId } = props;
  const template = getTemplate(info.storefront.template);
  const { tokens, menuLayout } = resolveTheme(template, info.storefront.theme as ThemeOverrides);
  const branch = info.branches.find((b) => b.id === branchId) ?? info.branches[0];
  const sections = normaliseSections(info.storefront.sections).filter((s) => s.visible);
  const totals = cartTotals(props.cart);

  return (
    <ThemeScope tokens={tokens} className="min-h-dvh">
      {props.topBar}
      <Header {...props} branch={branch} />
      <main className="pb-28">
        {sections.map((s) => {
          switch (s.id) {
            case "announcement":
              return info.storefront.announcement ? (
                <div key={s.id} className="bg-[var(--sf-accent)] px-4 py-2 text-center text-sm font-semibold text-[var(--sf-on-accent)]">
                  {info.storefront.announcement}
                </div>
              ) : null;
            case "hero":
              return <Hero key={s.id} info={info} template={template} branch={branch} onBook={props.onBook} onOrder={() => document.getElementById("sf-menu")?.scrollIntoView({ behavior: "smooth" })} />;
            case "offers":
              return <Offers key={s.id} info={info} branchId={branch?.id} />;
            case "featured":
              return <Featured key={s.id} {...props} cardStyle={template.cardStyle} />;
            case "loyalty":
              return branch?.loyalty ? <LoyaltyBand key={s.id} branch={branch} onJoin={props.onOpenAccount} /> : null;
            case "menu":
              return <MenuSection key={s.id} {...props} layout={menuLayout} cardStyle={template.cardStyle} />;
            case "about":
              return info.storefront.about ? <About key={s.id} info={info} /> : null;
            case "gallery":
              return <Gallery key={s.id} {...props} />;
            case "branches":
              return <Branches key={s.id} info={info} />;
            case "contact":
              return <Contact key={s.id} info={info} />;
            default:
              return null;
          }
        })}
        <footer className="mx-auto max-w-6xl px-4 pt-10 text-center text-xs text-[var(--sf-muted)]">
          © {new Date().getFullYear()} {info.restaurant.name} · Online ordering by F Cartel
        </footer>
      </main>
      {totals.count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
          <button
            onClick={props.onOpenCart}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-[var(--sf-radius)] bg-[var(--sf-primary)] px-5 py-3.5 text-[var(--sf-on-primary)] shadow-2xl"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-5 w-5" /> {totals.count} item{totals.count > 1 ? "s" : ""} · {formatCurrency(totals.subtotal)}
            </span>
            <span className="text-sm font-bold">View cart →</span>
          </button>
        </div>
      )}
    </ThemeScope>
  );
}

function Header(props: StoreSiteProps & { branch: StoreBranch | undefined }) {
  const { info, branch } = props;
  const count = cartTotals(props.cart).count;
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--sf-border)] bg-[color-mix(in_srgb,var(--sf-bg)_88%,transparent)] backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        {info.restaurant.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- uploaded logo
          <img src={info.restaurant.logoUrl} alt="" className="h-10 w-10 rounded-[calc(var(--sf-radius)*.6)] object-contain" />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-[calc(var(--sf-radius)*.6)] bg-[var(--sf-primary)] text-lg font-bold text-[var(--sf-on-primary)]">
            {info.restaurant.name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-bold leading-tight sm:text-lg">{info.restaurant.name}</div>
          {info.branches.length > 1 ? (
            <select
              aria-label="Outlet"
              value={branch?.id}
              onChange={(e) => props.onBranchChange(e.target.value)}
              className="max-w-full truncate bg-transparent text-xs text-[var(--sf-muted)] outline-none"
            >
              {info.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="truncate text-xs text-[var(--sf-muted)]">{branch ? hoursText(branch) : ""}</div>
          )}
        </div>
        {props.onBook && (
          <SfButton variant="outline" className="px-2.5 sm:px-3" onClick={props.onBook} aria-label="Book a table">
            <CalendarCheck className="h-5 w-5" />
            <span className="hidden sm:inline">Book a table</span>
          </SfButton>
        )}
        <SfButton variant="ghost" className="px-2.5" onClick={props.onOpenAccount} aria-label="Account">
          <User className="h-5 w-5" />
          <span className="hidden sm:inline">{props.signedInName ? props.signedInName.split(" ")[0] : "Sign in"}</span>
        </SfButton>
        <SfButton className="relative px-3" onClick={props.onOpenCart} aria-label="Cart">
          <ShoppingBag className="h-5 w-5" />
          {count > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sf-accent)] px-1 text-[11px] font-bold text-[var(--sf-on-accent)]">
              {count}
            </span>
          )}
        </SfButton>
      </div>
    </header>
  );
}

function ServiceChips({ branch }: { branch: StoreBranch | undefined }) {
  if (!branch) return null;
  const eta = branch.zones.length ? Math.min(...branch.zones.map((z) => z.etaMinutes)) : null;
  return (
    <div className="flex flex-wrap gap-2 text-xs font-medium">
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sf-soft)] px-3 py-1.5 text-[var(--sf-text)] ring-1 ring-[var(--sf-border)]">
        <Clock className="h-3.5 w-3.5" /> {hoursText(branch)}
      </span>
      {branch.delivery && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sf-soft)] px-3 py-1.5 text-[var(--sf-text)] ring-1 ring-[var(--sf-border)]">
          <Bike className="h-3.5 w-3.5" /> Delivery{eta ? ` · ${eta} min` : ""}
        </span>
      )}
      {branch.takeaway && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sf-soft)] px-3 py-1.5 text-[var(--sf-text)] ring-1 ring-[var(--sf-border)]">
          <Store className="h-3.5 w-3.5" /> Takeaway
        </span>
      )}
    </div>
  );
}

function Hero({
  info,
  template,
  branch,
  onOrder,
  onBook,
}: {
  info: StoreInfo;
  template: StoreTemplate;
  branch: StoreBranch | undefined;
  onOrder: () => void;
  onBook?: () => void;
}) {
  const sf = info.storefront;
  const title = sf.bannerTitle || info.restaurant.name;
  const subtitle = sf.bannerSubtitle || sf.tagline || "";
  const bg = sf.bannerUrl
    ? { backgroundImage: `linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.45)), url("${sf.bannerUrl}")`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: template.heroBackground };
  const onPhoto = !!sf.bannerUrl;
  // Light text on a photo or a dark hero background.
  const light = onPhoto || !!template.heroDark;
  const mutedCls = light ? "text-white/80" : "text-[var(--sf-muted)]";
  const cta = (
    <div className="flex flex-wrap gap-3">
      <SfButton onClick={onOrder} className="px-6 py-3 text-base">
        Order now
      </SfButton>
      {onBook && (
        <SfButton
          variant="outline"
          onClick={onBook}
          className={cn("px-6 py-3 text-base", light && "border-white/60 text-white hover:bg-white/10")}
        >
          <CalendarCheck className="h-5 w-5" /> Book a table
        </SfButton>
      )}
      {sf.tagline && template.hero !== "minimal" && sf.bannerSubtitle && (
        <span className={cn("self-center text-sm", mutedCls)}>{sf.tagline}</span>
      )}
    </div>
  );
  const art = (
    <div className="relative mx-auto flex aspect-square w-48 items-center justify-center sm:w-72">
      <div className="absolute inset-0 rounded-full bg-[var(--sf-accent)] opacity-25 blur-2xl" />
      <div className="absolute inset-0 rounded-full border border-dashed border-[color-mix(in_srgb,var(--sf-accent)_70%,transparent)]" />
      <div className="relative flex h-[84%] w-[84%] items-center justify-center rounded-full bg-[var(--sf-surface)] shadow-xl">
        <FoodIcon name={template.heroIcon} strokeWidth={1} className="h-1/2 w-1/2 text-[var(--sf-primary)]" />
      </div>
    </div>
  );

  // A banner photo gets its own layout so the recommended 16:9 picture is
  // seen whole: on phones the photo sits above the text (never cropped to a
  // strip), on wider screens the text sits on a gradient over its lower part.
  if (onPhoto) {
    const poster = template.hero === "poster" || template.hero === "fullbleed";
    return (
      <section className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sf.bannerUrl!}
          alt=""
          className="block aspect-[16/9] w-full object-cover object-center sm:max-h-[70vh] sm:min-h-[380px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-black/75 via-black/30 to-transparent sm:block"
        />
        <div className="sm:absolute sm:inset-x-0 sm:bottom-0">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 sm:gap-4 sm:py-10 sm:text-white">
            <h1
              className={cn(
                "max-w-3xl font-extrabold leading-[1.05] tracking-tight sm:drop-shadow-[0_2px_8px_rgba(0,0,0,.35)]",
                poster ? "text-3xl uppercase sm:text-6xl" : "text-3xl sm:text-6xl",
              )}
            >
              {title}
            </h1>
            {subtitle && <p className="max-w-xl text-base text-[var(--sf-muted)] sm:text-lg sm:text-white/90">{subtitle}</p>}
            {/* Solid pills over the photo; the theme's soft pill on phones. */}
            <div className="sm:[&_span]:bg-white/95 sm:[&_span]:text-neutral-900 sm:[&_span]:ring-0">
              <ServiceChips branch={branch} />
            </div>
            {template.hero !== "minimal" && (
              <div className="flex flex-wrap gap-3">
                <SfButton onClick={onOrder} className="px-6 py-3 text-base">
                  Order now
                </SfButton>
                {onBook && (
                  <SfButton
                    variant="outline"
                    onClick={onBook}
                    className="px-6 py-3 text-base sm:border-white/70 sm:bg-black/20 sm:text-white sm:backdrop-blur sm:hover:bg-white/10"
                  >
                    <CalendarCheck className="h-5 w-5" /> Book a table
                  </SfButton>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (template.hero === "split") {
    return (
      <section style={bg} className={cn(light && "text-white")}>
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:grid-cols-2 sm:py-20">
          <div className="flex flex-col gap-5">
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">{title}</h1>
            {subtitle && <p className={cn("max-w-md text-base sm:text-lg", mutedCls)}>{subtitle}</p>}
            <ServiceChips branch={branch} />
            {cta}
          </div>
          {!onPhoto && art}
        </div>
      </section>
    );
  }
  if (template.hero === "fullbleed" || template.hero === "poster") {
    const poster = template.hero === "poster";
    return (
      <section style={bg} className={cn("relative overflow-hidden", light && "text-white")}>
        {!onPhoto && (
          <div aria-hidden className="pointer-events-none absolute -right-16 top-1/2 -translate-y-1/2 select-none opacity-[.12] sm:right-6 sm:opacity-[.18]">
            <FoodIcon name={template.heroIcon} strokeWidth={0.75} className="h-[18rem] w-[18rem] sm:h-[26rem] sm:w-[26rem]" />
          </div>
        )}
        <div className="relative mx-auto flex min-h-[420px] max-w-6xl flex-col justify-end gap-5 px-4 py-14 sm:min-h-[520px]">
          <h1
            className={cn(
              "max-w-3xl font-extrabold leading-[0.95] tracking-tight",
              poster ? "text-5xl uppercase sm:text-8xl" : "text-4xl sm:text-7xl",
              poster && light && "drop-shadow-[0_3px_0_rgba(0,0,0,.25)]",
            )}
          >
            {title}
          </h1>
          {subtitle && <p className="max-w-xl text-base opacity-90 sm:text-xl">{subtitle}</p>}
          <ServiceChips branch={branch} />
          {cta}
        </div>
      </section>
    );
  }
  if (template.hero === "minimal") {
    return (
      <section style={bg} className={cn(light && "text-white")}>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 sm:py-14">
          <div className="text-sm font-semibold uppercase tracking-[.2em] text-[var(--sf-accent)]">{sf.tagline || info.restaurant.name}</div>
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">{title}</h1>
          {sf.bannerSubtitle && <p className={cn("max-w-xl", mutedCls)}>{sf.bannerSubtitle}</p>}
          <ServiceChips branch={branch} />
        </div>
      </section>
    );
  }
  if (template.hero === "stacked") {
    return (
      <section style={bg} className={cn(light && "text-white")}>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-4 py-12 text-center sm:py-16">
          {!onPhoto && (
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[color-mix(in_srgb,currentColor_25%,transparent)] sm:h-24 sm:w-24">
              <FoodIcon name={template.heroIcon} strokeWidth={1.25} className="h-10 w-10 text-[var(--sf-accent)] sm:h-12 sm:w-12" />
            </div>
          )}
          <h1 className="text-4xl font-extrabold leading-tight sm:text-6xl">{title}</h1>
          {subtitle && <p className={cn("max-w-xl text-base sm:text-lg", mutedCls)}>{subtitle}</p>}
          <div className="flex justify-center">
            <ServiceChips branch={branch} />
          </div>
          <div className="flex justify-center">{cta}</div>
        </div>
      </section>
    );
  }
  // centered
  return (
    <section style={bg} className={cn(light && "text-white")}>
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 py-14 text-center sm:py-20">
        <div className="text-xs font-semibold uppercase tracking-[.3em] text-[var(--sf-primary)]">— {info.restaurant.name} —</div>
        <h1 className="text-4xl font-bold leading-tight sm:text-6xl">{title}</h1>
        <div className="h-px w-24 bg-[var(--sf-accent)]" />
        {subtitle && <p className={cn("max-w-xl text-base sm:text-lg", mutedCls)}>{subtitle}</p>}
        <ServiceChips branch={branch} />
        <div className="pt-2">{cta}</div>
      </div>
    </section>
  );
}

function SectionTitle({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
      {icon}
      {children}
    </h2>
  );
}

function Offers({ info, branchId }: { info: StoreInfo; branchId?: string }) {
  const offers = info.offers.filter((o) => !o.branchId || o.branchId === branchId);
  if (!offers.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <div className="flex gap-3 overflow-x-auto pb-2">
        {offers.map((o, i) => (
          <div
            key={`${o.code}-${i}`}
            className="flex min-w-[240px] items-center gap-3 rounded-[var(--sf-radius)] border-2 border-dashed border-[var(--sf-accent)] bg-[color-mix(in_srgb,var(--sf-accent)_12%,var(--sf-surface))] px-4 py-3"
          >
            <Tag className="h-6 w-6 shrink-0 text-[var(--sf-primary)]" />
            <div>
              <div className="text-sm font-bold">{offerText(o)}</div>
              <div className="text-xs text-[var(--sf-muted)]">
                {o.code ? (
                  <>
                    Use code <span className="font-mono font-bold text-[var(--sf-text)]">{o.code}</span>
                  </>
                ) : (
                  "Applied automatically at checkout"
                )}
                {o.note && <span className="block">{o.note}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function AddControl({
  item,
  props,
  compact,
}: {
  item: PublicMenuItem;
  props: StoreSiteProps;
  compact?: boolean;
}) {
  const qty = qtyOfItem(props.cart, item.id);
  if (qty === 0) {
    return (
      <SfButton variant="primary" className={cn(compact ? "px-3 py-1.5 text-xs" : "px-4 py-2")} onClick={() => props.onAdd(item)}>
        <Plus className="h-4 w-4" /> Add
      </SfButton>
    );
  }
  return (
    <div className="inline-flex items-center overflow-hidden rounded-[var(--sf-radius)] bg-[var(--sf-primary)] text-[var(--sf-on-primary)]">
      <button aria-label={`Remove one ${item.name}`} className="px-2.5 py-2" onClick={() => props.onDecrement(item.id)}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-6 text-center text-sm font-bold">{qty}</span>
      <button aria-label={`Add one more ${item.name}`} className="px-2.5 py-2" onClick={() => props.onAdd(item)}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function priceOf(item: PublicMenuItem) {
  const base = Number(item.price);
  const variants = item.variants ?? [];
  if (variants.length) return `from ${formatCurrency(Math.min(...variants.map((v) => Number(v.price))))}`;
  if (item.halfPrice) return `${formatCurrency(Number(item.halfPrice))} / ${formatCurrency(base)}`;
  return formatCurrency(base);
}

function ItemCard({
  item,
  props,
  layout,
  cardStyle,
}: {
  item: PublicMenuItem;
  props: StoreSiteProps;
  layout: MenuLayout;
  cardStyle: CardStyle;
}) {
  const icon = props.icons?.[item.id];
  if (layout === "compact") {
    return (
      <div className="flex items-center gap-3 border-b border-[var(--sf-border)] py-3">
        <VegMark veg={item.isVeg} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{item.name}</div>
          {item.description && <div className="truncate text-xs text-[var(--sf-muted)]">{item.description}</div>}
        </div>
        <div className="text-sm font-bold">{priceOf(item)}</div>
        <AddControl item={item} props={props} compact />
      </div>
    );
  }
  if (layout === "list") {
    return (
      <div className={cn(cardClass(cardStyle), "flex gap-4 p-3")}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <VegMark veg={item.isVeg} />
            <span className="font-semibold">{item.name}</span>
          </div>
          <div className="text-sm font-bold text-[var(--sf-primary)]">{priceOf(item)}</div>
          {item.description && <p className="line-clamp-2 text-sm text-[var(--sf-muted)]">{item.description}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2">
          <DishImage src={item.imageUrl} icon={icon} name={item.name} className="h-24 w-24 rounded-[calc(var(--sf-radius)*.8)] text-[1.2rem]" />
          <div className="-mt-6">
            <AddControl item={item} props={props} compact />
          </div>
        </div>
      </div>
    );
  }
  if (layout === "magazine") {
    return (
      <div className={cn(cardClass(cardStyle), "grid grid-cols-[110px_1fr] sm:grid-cols-[150px_1fr]")}>
        <DishImage src={item.imageUrl} icon={icon} name={item.name} className="h-full min-h-[120px] w-full text-[1.3rem]" />
        <div className="flex flex-col gap-1.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-lg font-semibold leading-tight">{item.name}</span>
            <VegMark veg={item.isVeg} />
          </div>
          {item.description && <p className="line-clamp-2 text-sm italic text-[var(--sf-muted)]">{item.description}</p>}
          <div className="mt-auto flex items-center justify-between pt-2">
            <span className="font-bold tracking-wide text-[var(--sf-primary)]">{priceOf(item)}</span>
            <AddControl item={item} props={props} compact />
          </div>
        </div>
      </div>
    );
  }
  // grid
  return (
    <div className={cn(cardClass(cardStyle), "flex flex-col")}>
      <DishImage src={item.imageUrl} icon={icon} name={item.name} className="aspect-[4/3] w-full text-[1.6rem]" />
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start gap-2">
          <VegMark veg={item.isVeg} />
          <span className="font-semibold leading-tight">{item.name}</span>
        </div>
        {item.description && <p className="line-clamp-2 text-xs text-[var(--sf-muted)]">{item.description}</p>}
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-bold">{priceOf(item)}</span>
          <AddControl item={item} props={props} compact />
        </div>
      </div>
    </div>
  );
}

function MenuSection(props: StoreSiteProps & { layout: MenuLayout; cardStyle: CardStyle }) {
  const [q, setQ] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const categories = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (props.menu?.categories ?? [])
      .map((c) => ({
        ...c,
        items: c.items.filter(
          (i) =>
            (!vegOnly || i.isVeg) &&
            (!needle || i.name.toLowerCase().includes(needle) || (i.description ?? "").toLowerCase().includes(needle)),
        ),
      }))
      .filter((c) => c.items.length > 0);
  }, [props.menu, q, vegOnly]);
  const gridCols =
    props.layout === "grid"
      ? "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
      : props.layout === "magazine"
        ? "grid gap-4 md:grid-cols-2"
        : props.layout === "list"
          ? "grid gap-3 md:grid-cols-2"
          : "flex flex-col";
  return (
    <section id="sf-menu" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-12">
      <SectionTitle>Menu</SectionTitle>
      <div className="sticky top-[65px] z-20 -mx-4 mb-4 border-b border-[var(--sf-border)] bg-[var(--sf-bg)] px-4 pb-3 pt-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-muted)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search dishes"
              className="w-full rounded-full border border-[var(--sf-border)] bg-[var(--sf-surface)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--sf-primary)]"
            />
          </div>
          <button
            onClick={() => setVegOnly((v) => !v)}
            aria-pressed={vegOnly}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 text-sm font-medium",
              vegOnly ? "border-green-600 bg-green-600/10 text-green-700" : "border-[var(--sf-border)]",
            )}
          >
            <VegMark veg /> Veg
          </button>
        </div>
        <nav className="mt-2 flex gap-2 overflow-x-auto">
          {categories.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.id}`}
              className="whitespace-nowrap rounded-full bg-[var(--sf-soft)] px-3 py-1 text-sm font-medium ring-1 ring-[var(--sf-border)] hover:bg-[var(--sf-primary)] hover:text-[var(--sf-on-primary)]"
            >
              {c.name}
            </a>
          ))}
        </nav>
      </div>
      {props.menuLoading && <div className="py-16 text-center text-[var(--sf-muted)]">Loading menu…</div>}
      {!props.menuLoading && categories.length === 0 && (
        <div className="py-16 text-center text-[var(--sf-muted)]">{q || vegOnly ? "No dishes match." : "The menu will appear here."}</div>
      )}
      <div className="flex flex-col gap-10">
        {categories.map((c) => (
          <div key={c.id} id={`cat-${c.id}`} className="scroll-mt-40">
            <h3 className="mb-3 text-xl font-bold">
              {c.name} <span className="text-sm font-normal text-[var(--sf-muted)]">({c.items.length})</span>
            </h3>
            <div className={gridCols}>
              {c.items.map((item) => (
                <ItemCard key={`${c.id}-${item.id}`} item={item} props={props} layout={props.layout} cardStyle={props.cardStyle} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Featured(props: StoreSiteProps & { cardStyle: CardStyle }) {
  const all = (props.menu?.categories ?? []).flatMap((c) => c.items);
  const ids = props.info.featured.filter((f) => f.branchId === props.branchId).map((f) => f.id);
  const items = ids.map((id) => all.find((i) => i.id === id)).filter((i): i is PublicMenuItem => !!i);
  // No picks yet: the restaurant's starred favourites.
  const shown = items.length ? items : (props.menu?.categories.find((c) => c.id === "favourites")?.items ?? []).slice(0, 8);
  if (!shown.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12">
      <SectionTitle icon={<Sparkles className="h-6 w-6 text-[var(--sf-accent)]" />}>Most loved</SectionTitle>
      <div className="flex snap-x gap-4 overflow-x-auto pb-3">
        {shown.map((item) => (
          <div key={item.id} className={cn(cardClass(props.cardStyle), "w-56 shrink-0 snap-start")}>
            <DishImage src={item.imageUrl} icon={props.icons?.[item.id]} name={item.name} className="aspect-square w-full text-[2rem]" />
            <div className="flex flex-col gap-2 p-3">
              <div className="flex items-start gap-2">
                <VegMark veg={item.isVeg} />
                <span className="line-clamp-1 font-semibold">{item.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold">{priceOf(item)}</span>
                <AddControl item={item} props={props} compact />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function LoyaltyBand({ branch, onJoin }: { branch: StoreBranch; onJoin: () => void }) {
  const l = branch.loyalty!;
  const earn =
    l.mode === "CASHBACK"
      ? `${l.cashbackPercent}% cashback on every order`
      : `1 point for every ₹${l.earnPerCurrency}${l.pointValue ? ` · 1 point = ${formatCurrency(l.pointValue)}` : ""}`;
  const perks = [
    l.signupBonus ? `${l.signupBonus} points when you join` : null,
    l.firstOnlineBonus ? `${l.firstOnlineBonus} bonus points on your first online order` : null,
    l.referrerBonus ? `${l.referrerBonus} points for every friend you refer` : null,
  ].filter(Boolean);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12">
      <div className="relative overflow-hidden rounded-[calc(var(--sf-radius)+6px)] bg-[var(--sf-primary)] p-6 text-[var(--sf-on-primary)] sm:p-8">
        <Crown aria-hidden className="absolute -right-6 -top-6 h-40 w-40 opacity-15" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider opacity-90">
              <Gift className="h-4 w-4" /> {l.name}
            </div>
            <div className="text-2xl font-bold sm:text-3xl">{earn}</div>
            {perks.length > 0 && (
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
                {perks.map((p) => (
                  <li key={p} className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5" />
                    {p}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <SfButton variant="accent" className="px-6 py-3" onClick={onJoin}>
            Join / view my points
          </SfButton>
        </div>
      </div>
    </section>
  );
}

function About({ info }: { info: StoreInfo }) {
  return (
    <section className="mx-auto max-w-3xl px-4 pt-14 text-center">
      <SectionTitle>
        <span className="mx-auto">Our story</span>
      </SectionTitle>
      <p className="whitespace-pre-line text-base leading-relaxed text-[var(--sf-muted)] sm:text-lg">{info.storefront.about}</p>
    </section>
  );
}

function Gallery(props: StoreSiteProps) {
  const items = (props.menu?.categories ?? [])
    .flatMap((c) => c.items)
    .filter((i, idx, arr) => arr.findIndex((x) => x.id === i.id) === idx)
    .slice(0, 10);
  if (items.length < 4) return null;
  return (
    <section className="pt-14">
      <div className="flex gap-2 overflow-hidden">
        {items.map((i) => (
          <DishImage key={i.id} src={i.imageUrl} icon={props.icons?.[i.id]} name={i.name} className="aspect-square w-40 shrink-0 text-[2.2rem] sm:w-56" />
        ))}
      </div>
    </section>
  );
}

function Branches({ info }: { info: StoreInfo }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-14">
      <SectionTitle icon={<MapPin className="h-6 w-6 text-[var(--sf-primary)]" />}>
        {info.branches.length > 1 ? "Our outlets" : "Find us"}
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {info.branches.map((b) => (
          <div key={b.id} className="flex flex-col gap-2 rounded-[var(--sf-radius)] border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
            <div className="font-semibold">{b.name}</div>
            {b.address && <div className="text-sm text-[var(--sf-muted)]">{b.address}</div>}
            <div className={cn("text-sm font-medium", b.open && !b.paused ? "text-green-600" : "text-red-600")}>{hoursText(b)}</div>
            <div className="flex flex-wrap gap-2 text-xs text-[var(--sf-muted)]">
              {b.delivery && (
                <span className="inline-flex items-center gap-1">
                  <Bike className="h-3.5 w-3.5" /> Delivery
                </span>
              )}
              {b.takeaway && (
                <span className="inline-flex items-center gap-1">
                  <ShoppingBag className="h-3.5 w-3.5" /> Takeaway
                </span>
              )}
              {b.cod && (
                <span className="inline-flex items-center gap-1">
                  <Banknote className="h-3.5 w-3.5" /> Cash on delivery
                </span>
              )}
              {b.payNow && (
                <span className="inline-flex items-center gap-1">
                  <Smartphone className="h-3.5 w-3.5" /> UPI
                </span>
              )}
            </div>
            {b.phone && (
              <a href={`tel:${b.phone}`} className="text-sm font-medium text-[var(--sf-primary)]">
                {b.phone}
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Contact({ info }: { info: StoreInfo }) {
  const sf = info.storefront;
  const links = [
    sf.contactPhone && { href: `tel:${sf.contactPhone}`, icon: <Phone className="h-4 w-4" />, label: sf.contactPhone },
    sf.whatsapp && { href: `https://wa.me/${sf.whatsapp.replace(/\D/g, "").replace(/^(?=\d{10}$)/, "91")}`, icon: <MessageCircle className="h-4 w-4" />, label: "WhatsApp" },
    sf.contactEmail && { href: `mailto:${sf.contactEmail}`, icon: <Mail className="h-4 w-4" />, label: sf.contactEmail },
    sf.instagram && {
      href: sf.instagram.startsWith("http") ? sf.instagram : `https://instagram.com/${sf.instagram.replace(/^@/, "")}`,
      icon: <Instagram className="h-4 w-4" />,
      label: "Instagram",
    },
    sf.facebook && { href: sf.facebook.startsWith("http") ? sf.facebook : `https://facebook.com/${sf.facebook}`, icon: <Facebook className="h-4 w-4" />, label: "Facebook" },
  ].filter(Boolean) as { href: string; icon: React.ReactNode; label: string }[];
  if (!links.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-14">
      <div className="flex flex-wrap justify-center gap-3">
        {links.map((l) => (
          <a
            key={l.href}
            href={l.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--sf-border)] bg-[var(--sf-surface)] px-4 py-2 text-sm font-medium hover:border-[var(--sf-primary)]"
          >
            {l.icon} {l.label}
          </a>
        ))}
      </div>
    </section>
  );
}
