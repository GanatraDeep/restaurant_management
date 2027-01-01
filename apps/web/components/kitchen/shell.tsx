"use client";

import type { SessionUser } from "@nodedr-restaurant/types";
import { ArrowLeftRight, Search } from "lucide-react";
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
import { useNavBadges } from "@/hooks/use-nav-badges";
import { BRAND } from "@/lib/brand";
import { T, dual, tr, useI18n } from "@/lib/i18n/context";
import { ltext } from "@/lib/sop";
import { cn } from "@/lib/utils";

type NavGroup = "kitchen" | "pos" | "staff" | "app";

interface ShellNavItem {
  key: string;
  /** Kitchen SOPs, the POS, staff & payroll, or all (settings / admin). */
  group: NavGroup;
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

/** Rasoi OS's sections, in order: the kitchen, then the POS (rail on desktop, bottom bar on phones). */
export const SHELL_NAV: ShellNavItem[] = [
  { key: "home", group: "kitchen", href: "/sop", label: { en: "Kitchen", hi: "किचन", gu: "રસોડું", mr: "किचन" }, short: "KITCHEN", permission: "sop.view" },
  { key: "dishes", group: "kitchen", href: "/sop/dishes", label: { en: "Dish Library", hi: "डिश लाइब्रेरी", gu: "ડીશ લાઇબ્રેરી", mr: "डिश लायब्ररी" }, short: "DISHES", permission: "kitchen.dishes.view", match: ["/sop/new"] },
  { key: "cleaning", group: "kitchen", href: "/sop/guides/cleaning", label: { en: "Cleaning & Washing", hi: "सफाई और धुलाई", gu: "સફાઈ અને ધોવા", mr: "स्वच्छता आणि धुणे" }, short: "CLEANING", permission: "kitchen.cleaning.view" },
  { key: "storage", group: "kitchen", href: "/sop/guides/storage", label: { en: "Storage", hi: "स्टोरेज", gu: "સંગ્રહ", mr: "स्टोरेज" }, short: "STORAGE", permission: "kitchen.storage.view" },
  { key: "hygiene", group: "kitchen", href: "/sop/guides/hygiene", label: { en: "Hygiene Tips", hi: "हाइजीन टिप्स", gu: "સ્વચ્છતા ટિપ્સ", mr: "स्वच्छता टिपा" }, short: "HYGIENE", permission: "kitchen.hygiene.view" },
  { key: "delivery", group: "kitchen", href: "/sop/delivery", label: { en: "Delivery & Online", hi: "डिलीवरी और ऑनलाइन", gu: "ડિલિવરી અને ઓનલાઇન", mr: "वितरण आणि ऑनलाइन" }, short: "PLAYBOOKS", permission: "kitchen.delivery.view" },
  { key: "checklists", group: "kitchen", href: "/sop/checklists", label: { en: "Checklist", hi: "चेकलिस्ट", gu: "ચેકલિસ્ટ", mr: "चेकलिस्ट" }, short: "CHECKLIST", permission: "kitchen.checklists.view" },
  { key: "party", group: "kitchen", href: "/sop/guides/party", label: { en: "Party List", hi: "पार्टी लिस्ट", gu: "પાર્ટી યાદી", mr: "पक्ष यादी" }, short: "PARTY", permission: "kitchen.party.view" },
  { key: "directory", group: "kitchen", href: "/sop/directory", label: { en: "Directory", hi: "डायरेक्टरी", gu: "ડિરેક્ટરી", mr: "निर्देशिका" }, short: "DIRECTORY", permission: "kitchen.directory.view" },
  { key: "amc", group: "kitchen", href: "/sop/amc", label: { en: "AMC & Maintenance", hi: "AMC और मेंटेनेंस", gu: "AMC અને જાળવણી", mr: "AMC आणि देखभाल" }, short: "AMC", permission: "kitchen.amc.view" },
  { key: "costing", group: "kitchen", href: "/sop/costing", label: { en: "Food Costing", hi: "फूड कॉस्टिंग", gu: "ફૂડ કોસ્ટિંગ", mr: "अन्न खर्च" }, short: "COSTING", permission: "kitchen.costing.view" },
  { key: "photos", group: "kitchen", href: "/sop/photos", label: { en: "Photo Log", hi: "फोटो लॉग", gu: "ફોટો લોગ", mr: "फोटो लॉग" }, short: "PHOTOS", permission: "kitchen.photos.view" },
  { key: "training", group: "kitchen", href: "/sop/training", label: { en: "Training", hi: "ट्रेनिंग", gu: "તાલીમ", mr: "प्रशिक्षण" }, short: "TRAINING", permission: "kitchen.training.view" },
  { key: "community", group: "kitchen", href: "/sop/community", label: { en: "Community", hi: "कम्युनिटी", gu: "સમુદાય", mr: "समुदाय" }, short: "COMMUNITY", permission: "sop.manage", ownerOnly: true },
  { key: "pos", group: "pos", href: "/pos", label: { en: "Billing (POS)", hi: "बिलिंग", gu: "બિલિંગ (POS)", mr: "बिलिंग (POS)" }, short: "POS", permission: "orders.create" },
  { key: "orders", group: "pos", href: "/orders", label: { en: "Orders", hi: "ऑर्डर", gu: "ઓર્ડર", mr: "ऑर्डर" }, short: "ORDERS", permission: "orders.create" },
  { key: "tables", group: "pos", href: "/tables", label: { en: "Tables", hi: "टेबल", gu: "કોષ્ટકો", mr: "टेबल्स" }, short: "TABLES", permission: "tables.view" },
  { key: "kds", group: "pos", href: "/kds", label: { en: "Kitchen Display", hi: "किचन डिस्प्ले", gu: "કિચન ડિસ્પ્લે", mr: "किचन डिस्प्ले" }, short: "KDS", permission: "kds.manage" },
  { key: "menu", group: "pos", href: "/menu", label: { en: "Menu & Add-ons", hi: "मेनू और ऐड-ऑन", gu: "મેનુ અને એડ-ઓન્સ", mr: "मेनू आणि ॲड-ऑन" }, short: "MENU", permission: "menu.view" },
  { key: "riders", group: "pos", href: "/delivery", label: { en: "Home Delivery", hi: "होम डिलीवरी", gu: "હોમ ડિલિવરી", mr: "होम डिलिव्हरी" }, short: "RIDERS", permission: "delivery.manage" },
  { key: "storefront", group: "pos", href: "/storefront", label: { en: "Online Store", hi: "ऑनलाइन स्टोर", gu: "ઓનલાઈન સ્ટોર", mr: "ऑनलाइन स्टोअर" }, short: "STORE", permission: "settings.manage" },
  { key: "reservations", group: "pos", href: "/reservations", label: { en: "Reservations", hi: "बुकिंग", gu: "આરક્ષણ", mr: "आरक्षण" }, short: "BOOKINGS", permission: "reservations.manage" },
  { key: "customers", group: "pos", href: "/customers", label: { en: "Customers", hi: "ग्राहक", gu: "ગ્રાહકો", mr: "ग्राहक" }, short: "CUSTOMERS", permission: "customers.manage" },
  { key: "loyalty", group: "pos", href: "/loyalty", label: { en: "Loyalty", hi: "लॉयल्टी", gu: "વફાદારી", mr: "निष्ठा" }, short: "LOYALTY", permission: "customers.manage" },
  { key: "stock", group: "pos", href: "/inventory", label: { en: "Stock", hi: "स्टॉक", gu: "સ્ટોક", mr: "साठा" }, short: "STOCK", permission: "inventory.manage" },
  { key: "sales", group: "pos", href: "/dashboard", label: { en: "Sales Dashboard", hi: "सेल्स डैशबोर्ड", gu: "વેચાણ ડેશબોર્ડ", mr: "विक्री डॅशबोर्ड" }, short: "SALES", permission: "dashboard.sales.view" },
  { key: "reports", group: "pos", href: "/reports", label: { en: "Reports", hi: "रिपोर्ट", gu: "અહેવાલો", mr: "अहवाल" }, short: "REPORTS", permission: "reports.access" },
  { key: "punch", group: "staff", href: "/staff/punch", label: { en: "Punch In / Out", hi: "पंच इन / आउट", gu: "પંચ ઇન/આઉટ", mr: "पंच इन/आउट" }, short: "PUNCH" },
  { key: "people", group: "staff", href: "/staff/people", label: { en: "Staff & Pay", hi: "स्टाफ और वेतन", gu: "સ્ટાફ અને પે", mr: "कर्मचारी आणि वेतन" }, short: "STAFF", permission: "payroll.manage" },
  { key: "attendance", group: "staff", href: "/staff/attendance", label: { en: "Attendance", hi: "हाज़िरी", gu: "હાજરી", mr: "हजेरी" }, short: "ATTEND", permission: "payroll.manage" },
  { key: "payroll", group: "staff", href: "/staff/payroll", label: { en: "Payroll & Payslips", hi: "पेरोल और पे-स्लिप", gu: "પેરોલ અને પેસ્લિપ્સ", mr: "वेतन आणि पेस्लिप्स" }, short: "PAYROLL", permission: "payroll.manage", match: ["/staff/payslip"] },
  { key: "settings", group: "app", href: "/settings", label: { en: "Settings", hi: "सेटिंग्स", gu: "સેટિંગ્સ", mr: "सेटिंग्ज" }, short: "SETTINGS", permission: "settings.manage" },
  { key: "admin", group: "app", href: "/admin", label: { en: "Admin console", hi: "एडमिन", gu: "એડમિન કન્સોલ", mr: "ॲडमिन कन्सोल" }, short: "ADMIN", superAdmin: true },
];

const GROUP_LABEL: Record<Exclude<NavGroup, "app">, LText> = {
  kitchen: { en: "Kitchen", hi: "किचन", gu: "રસોડું", mr: "किचन" },
  pos: { en: "POS & Sales", hi: "बिलिंग और बिक्री", gu: "POS અને વેચાણ", mr: "POS आणि विक्री" },
  staff: { en: "Staff & Payroll", hi: "स्टाफ और पेरोल", gu: "સ્ટાફ અને પગારપત્રક", mr: "कर्मचारी आणि वेतन" },
};

/** Routes the shell lets people open, with the permission each needs (route guard). */
export const SHELL_ROUTES = [
  ...SHELL_NAV.filter((n) => !n.superAdmin).map((n) => ({ href: n.href, permission: n.permission })),
  { href: "/staff/payslip", permission: "payroll.manage" },
  // Everyone can open their own profile and change their password.
  { href: "/settings/profile" },
];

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
  const { data: today } = useChecklistsToday(branchId);
  const { data: amc } = useCompliance(branchId, hasPermission(user, "kitchen.amc.view"));
  return {
    checklists: today?.checklists.filter((c) => c.overdue).length ?? 0,
    amc: amc?.filter((c) => c.overdue || c.dueSoon).length ?? 0,
  } as Record<string, number>;
}

/** POS sections with something new (an order, a reservation, low stock): a dot. */
function usePosDots() {
  const { nav } = useNavBadges();
  return (href: string) => !!nav[href];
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
        placeholder={dual("Search dishes…", "डिश खोजें", "  /  ")}
        aria-label={tr("Search dishes")}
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
  const dot = usePosDots();
  const manager = hasPermission(user, "sop.manage");
  const role = user.isSuperAdmin && !user.permissions.length ? "Platform admin" : manager ? "Owner / manager" : "Staff";
  // The open section's group: the POS gets the full width (billing, tables,
  // kitchen display) and the phone bar shows that group's sections.
  const activeItem = items.find((n) => isActive(n, pathname));
  const kitchenItems = items.filter((n) => n.group === "kitchen");
  const posItems = items.filter((n) => n.group === "pos");
  const staffItems = items.filter((n) => n.group === "staff");
  const appItems = items.filter((n) => n.group === "app");
  const lists: Record<Exclude<NavGroup, "app">, ShellNavItem[]> = { kitchen: kitchenItems, pos: posItems, staff: staffItems };
  const group: Exclude<NavGroup, "app"> =
    activeItem?.group === "staff"
      ? "staff"
      : activeItem?.group === "pos" || (activeItem?.group === "app" && !kitchenItems.length) || (!activeItem && !kitchenItems.length)
        ? "pos"
        : "kitchen";
  const wide = activeItem?.group === "pos" || activeItem?.href === "/staff/attendance" || activeItem?.href === "/staff/payroll";
  // The phone bar shows the open group; these switch to the others.
  const others = (["kitchen", "pos", "staff"] as const).filter((g) => g !== group && lists[g].length).map((g) => ({ g, item: lists[g][0] }));
  const phoneItems = [...lists[group], ...appItems];
  const groupCount = (["kitchen", "pos", "staff"] as const).filter((g) => lists[g].length).length;

  const railLink = (n: ShellNavItem) => {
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
        {!badge && dot(n.href) ? <span aria-label={tr("New")} className="h-2 w-2 rounded-full bg-[#C9524F]" /> : null}
      </Link>
    );
  };
  const groupHead = (g: Exclude<NavGroup, "app">) => (
    <p className="mb-1 mt-4 px-3 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground/80">
      {ltext(GROUP_LABEL[g], locale)}
    </p>
  );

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
          <T s={"Role:"} />{" "}<b className="font-bold text-primary">{role}</b>
        </span>
        <div className="flex shrink-0 items-center">
          <LanguageSwitcher compact />
          <NotificationBell />
          <UserMenu user={user} />
        </div>
      </header>

      <div className={cn("mx-auto flex w-full flex-1", wide ? "max-w-none" : "max-w-[1180px]")}>
        <nav aria-label={tr("Sections")} className="hidden w-[220px] shrink-0 flex-col gap-0.5 border-r border-border px-2.5 py-4 lg:flex print:hidden">
          <div className="mb-3 px-1"><BranchSwitcher /></div>
          {/* The open group first, so the POS isn't below fourteen kitchen sections while billing. */}
          {([group, ...(["kitchen", "pos", "staff"] as const).filter((g) => g !== group)] as const).map((g) => {
            const list = lists[g];
            return list.length ? (
              <div key={g} className="flex flex-col gap-0.5">
                {groupCount > 1 && groupHead(g)}
                {list.map(railLink)}
              </div>
            ) : null;
          })}
          {appItems.length > 0 && <div className="my-2 border-t border-border" />}
          {appItems.map(railLink)}
        </nav>
        <main className="min-w-0 flex-1 p-4 pb-28 sm:p-6 sm:pb-28 lg:px-7 lg:pb-10 print:p-0">
          <div className="mb-4 lg:hidden"><BranchSwitcher /></div>
          {children}
        </main>
      </div>
      <EntityDialogHost />

      <nav aria-label={tr("Sections")} className="fixed inset-x-0 bottom-0 z-40 flex justify-start gap-0.5 overflow-x-auto border-t border-border bg-background/[0.98] px-1 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden print:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {others.map(({ g, item }) => (
          <Link
            key={g}
            href={item.href}
            className="flex min-w-[64px] shrink-0 flex-col items-center gap-1 border-r border-border px-1.5 py-1 font-mono text-[9.5px] font-bold tracking-wide text-primary"
          >
            <ArrowLeftRight className="h-5 w-5" aria-hidden />
            {g === "pos" ? "POS" : g === "staff" ? "STAFF" : "KITCHEN"}
          </Link>
        ))}
        {phoneItems.map((n) => {
          const active = isActive(n, pathname);
          const badge = badges[n.key];
          return (
            <Link key={n.key} href={n.href} aria-current={active ? "page" : undefined}
              className={cn("relative flex min-w-[64px] shrink-0 flex-col items-center gap-1 px-1.5 py-1 font-mono text-[9.5px] tracking-wide", active ? cn("font-bold", SECTION_COLOR[n.key]?.text ?? "text-primary") : "text-muted-foreground")}>
              <NavIcon k={n.key} active={active} phone />
              {n.short}
              {badge ? <span className="absolute right-1 top-0 rounded-full bg-[#C9524F] px-1 text-[9px] font-bold text-white">{badge}</span> : null}
              {!badge && dot(n.href) ? <span aria-label={tr("New")} className="absolute right-3 top-0.5 h-2 w-2 rounded-full bg-[#C9524F]" /> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
