"use client";

import type { SessionUser } from "@nodedr-restaurant/types";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { LText } from "@nodedr-restaurant/types";
import { EntityDialogHost } from "@/components/layout/entity-dialog-host";
import { BranchSwitcher } from "@/components/layout/branch-switcher";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { UserMenu } from "@/components/layout/user-menu";
import { SECTION_COLOR, SECTION_ICONS } from "@/components/kitchen/icons";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { hasPermission } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useRestaurantBranding } from "@/hooks/use-settings";
import { useChecklistsToday, useCompliance } from "@/hooks/use-sop";
import { BRAND } from "@/lib/brand";
import { useI18n } from "@/lib/i18n/context";
import { ltext } from "@/lib/sop";
import { cn } from "@/lib/utils";

interface ShellNavItem {
  key: string;
  href: string;
  label: LText;
  /** Short label for the phone bottom bar. */
  short: string;
  permission?: string;
  superAdmin?: boolean;
  /** Only the restaurant's owner sees it (Community). */
  ownerOnly?: boolean;
  /** Also active on these paths. */
  match?: string[];
}

/** The Kitchen SOP app's sections, in its order (rail on desktop, bottom bar on phones). */
export const SHELL_NAV: ShellNavItem[] = [
  { key: "home", href: "/sop", label: { en: "Kitchen", hi: "किचन" }, short: "KITCHEN", permission: "sop.view" },
  { key: "dishes", href: "/sop/dishes", label: { en: "Dish Library", hi: "डिश लाइब्रेरी" }, short: "DISHES", permission: "sop.view", match: ["/sop/new"] },
  { key: "cleaning", href: "/sop/guides/cleaning", label: { en: "Cleaning & Washing", hi: "सफाई और धुलाई" }, short: "CLEANING", permission: "sop.view" },
  { key: "storage", href: "/sop/guides/storage", label: { en: "Storage", hi: "स्टोरेज" }, short: "STORAGE", permission: "sop.view" },
  { key: "hygiene", href: "/sop/guides/hygiene", label: { en: "Hygiene Tips", hi: "हाइजीन टिप्स" }, short: "HYGIENE", permission: "sop.view" },
  { key: "delivery", href: "/sop/delivery", label: { en: "Delivery & Online", hi: "डिलीवरी और ऑनलाइन" }, short: "DELIVERY", permission: "sop.view" },
  { key: "checklists", href: "/sop/checklists", label: { en: "Checklist", hi: "चेकलिस्ट" }, short: "CHECKLIST", permission: "sop.view" },
  { key: "party", href: "/sop/guides/party", label: { en: "Party List", hi: "पार्टी लिस्ट" }, short: "PARTY", permission: "sop.view" },
  { key: "directory", href: "/sop/directory", label: { en: "Directory", hi: "डायरेक्टरी" }, short: "DIRECTORY", permission: "sop.view" },
  { key: "amc", href: "/sop/amc", label: { en: "AMC & Maintenance", hi: "AMC और मेंटेनेंस" }, short: "AMC", permission: "sop.manage" },
  { key: "costing", href: "/sop/costing", label: { en: "Food Costing", hi: "फूड कॉस्टिंग" }, short: "COSTING", permission: "sop.manage" },
  { key: "photos", href: "/sop/photos", label: { en: "Photo Log", hi: "फोटो लॉग" }, short: "PHOTOS", permission: "sop.manage" },
  { key: "training", href: "/sop/training", label: { en: "Training", hi: "ट्रेनिंग" }, short: "TRAINING", permission: "sop.manage" },
  { key: "community", href: "/sop/community", label: { en: "Community", hi: "कम्युनिटी" }, short: "COMMUNITY", permission: "sop.manage", ownerOnly: true },
  { key: "settings", href: "/settings", label: { en: "Settings", hi: "सेटिंग्स" }, short: "SETTINGS", permission: "settings.manage" },
  { key: "admin", href: "/admin", label: { en: "Admin console", hi: "एडमिन" }, short: "ADMIN", superAdmin: true },
];

/** Routes the shell lets people open, with the permission each needs (route guard). */
export const SHELL_ROUTES = SHELL_NAV.filter((n) => !n.superAdmin).map((n) => ({ href: n.href, permission: n.permission }));

function isActive(item: ShellNavItem, path: string) {
  if (item.href === "/sop") return path === "/sop" || (/^\/sop\/[^/]+(\/edit)?$/.test(path) && !SHELL_NAV.some((n) => n.href !== "/sop" && path.startsWith(n.href)));
  return path === item.href || path.startsWith(`${item.href}/`) || path.startsWith(`${item.href}?`) || !!item.match?.some((m) => path.startsWith(m));
}

/** A section's icon: its own colour when open, faint otherwise. */
function NavIcon({ k, active, phone }: { k: string; active: boolean; phone?: boolean }) {
  const Icon = SECTION_ICONS[k];
  if (!Icon) return null;
  return (
    <Icon
      aria-hidden
      className={cn("shrink-0", phone ? "h-5 w-5" : "h-[17px] w-[17px]", active ? (SECTION_COLOR[k]?.text ?? "text-primary") : "text-muted-foreground/70")}
      strokeWidth={active ? 2.3 : 1.9}
    />
  );
}

function useBadges(user?: SessionUser) {
  const { branchId } = useBranch();
  const manager = hasPermission(user, "sop.manage");
  const { data: today } = useChecklistsToday(branchId);
  const { data: amc } = useCompliance(branchId, manager);
  return {
    checklists: today?.checklists.filter((c) => c.overdue).length ?? 0,
    amc: amc?.filter((c) => c.overdue || c.dueSoon).length ?? 0,
  } as Record<string, number>;
}

function TopSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <form
      className="relative min-w-0 flex-1"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/sop${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground opacity-70" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search dishes…  /  डिश खोजें"
        aria-label="Search dishes"
        className="h-9 w-full rounded-full border border-border bg-secondary pl-8 pr-3 text-[13.5px] outline-none placeholder:text-muted-foreground/80 focus:border-primary"
      />
    </form>
  );
}

/**
 * Rasoi OS app shell, after the Kitchen SOP app: a sticky top bar (brand,
 * search, role chip), a side rail of sections on desktop and a bottom bar of
 * the same sections on phones.
 */
export function KitchenShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { locale } = useI18n();
  const { data: restaurant } = useRestaurantBranding();
  const badges = useBadges(user);
  const items = SHELL_NAV.filter((n) =>
    n.superAdmin ? user.isSuperAdmin : (!n.ownerOnly || user.roleName === "OWNER") && (!n.permission || hasPermission(user, n.permission)),
  );
  const manager = hasPermission(user, "sop.manage");
  const role = user.isSuperAdmin && !user.permissions.length ? "Platform admin" : manager ? "Owner / manager" : "Staff";

  return (
    <div className="flex min-h-screen flex-col bg-background print:block">
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur print:hidden">
        <Link href="/sop" className="flex shrink-0 items-center gap-2" aria-label={`${BRAND.name} home`}>
          {restaurant?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={restaurant.logoUrl} alt="" className="h-8 w-8 rounded-lg object-contain" />
          ) : (
            <Logo size={32} />
          )}
          <span className="hidden flex-col leading-none sm:flex">
            <span className="text-base font-extrabold tracking-tight text-primary">{BRAND.name}</span>
            <span className="mt-0.5 max-w-40 truncate font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
              {restaurant?.name ?? "Kitchen SOPs"}
            </span>
          </span>
        </Link>
        <Suspense fallback={<div className="min-w-0 flex-1" />}>
          <TopSearch />
        </Suspense>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1.5 text-xs text-muted-foreground md:flex">
          Role: <b className="font-bold text-primary">{role}</b>
        </span>
        <div className="flex shrink-0 items-center">
          <LanguageSwitcher compact />
          <NotificationBell />
          <UserMenu user={user} />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1180px] flex-1">
        <nav aria-label="Sections" className="hidden w-[220px] shrink-0 flex-col gap-0.5 border-r border-border px-2.5 py-4 lg:flex print:hidden">
          <div className="mb-3 px-1"><BranchSwitcher /></div>
          {items.map((n) => {
            const active = isActive(n, pathname);
            const badge = badges[n.key];
            return (
              <Link
                key={n.key}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13.5px] font-semibold transition-colors",
                  active ? cn(SECTION_COLOR[n.key]?.soft ?? "bg-secondary", "text-foreground") : "text-muted-foreground hover:bg-secondary/60",
                )}
              >
                <NavIcon k={n.key} active={active} />
                <span className="min-w-0 flex-1 truncate">{ltext(n.label, locale)}</span>
                {badge ? <span className="rounded-full bg-[#C9524F] px-1.5 font-mono text-[10px] font-bold text-white">{badge}</span> : null}
              </Link>
            );
          })}
        </nav>
        <main className="min-w-0 flex-1 p-4 pb-28 sm:p-6 sm:pb-28 lg:px-7 lg:pb-10 print:p-0">
          <div className="mb-4 lg:hidden"><BranchSwitcher /></div>
          {children}
        </main>
      </div>
      <EntityDialogHost />

      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 flex justify-start gap-0.5 overflow-x-auto border-t border-border bg-background/[0.98] px-1 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden print:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((n) => {
          const active = isActive(n, pathname);
          const badge = badges[n.key];
          return (
            <Link key={n.key} href={n.href} aria-current={active ? "page" : undefined}
              className={cn("relative flex min-w-[64px] shrink-0 flex-col items-center gap-1 px-1.5 py-1 font-mono text-[9.5px] tracking-wide", active ? cn("font-bold", SECTION_COLOR[n.key]?.text ?? "text-primary") : "text-muted-foreground")}>
              <NavIcon k={n.key} active={active} phone />
              {n.short}
              {badge ? <span className="absolute right-1 top-0 rounded-full bg-[#C9524F] px-1 text-[9px] font-bold text-white">{badge}</span> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
