// Inside the F Cartel desktop / Android app, links that leave the POS (other
// sites, WhatsApp, maps, downloads) and "new tab" links open in the device's
// default browser instead of replacing the POS in the app window. The app
// exposes window.nativePrint.openExternal(url) for this.

/** Same-site pages that need the app's login session stay in the app. */
const KEEP_IN_APP = [/^\/customer-display(\/|$)/];

/**
 * Should a link to `href` (from a page at `base`) open in the system
 * browser? Yes for other sites and app-launch schemes (mailto, tel,
 * WhatsApp, UPI…), and for this site's pages opened in a new tab — except
 * the few that need the app's session.
 */
export function shouldOpenExternally(href: string, base: string, target?: string | null): boolean {
  let url: URL;
  let here: URL;
  try {
    here = new URL(base);
    url = new URL(href, here);
  } catch {
    return false;
  }
  if (url.protocol === "javascript:" || url.protocol === "blob:" || url.protocol === "data:") return false;
  if (url.protocol !== "http:" && url.protocol !== "https:") return true; // mailto:, tel:, whatsapp:, upi:…
  if (url.origin !== here.origin) return true;
  if ((target ?? "").toLowerCase() === "_blank") return !KEEP_IN_APP.some((re) => re.test(url.pathname));
  return false;
}

type Bridge = { openExternal?: (url: string) => unknown };

function bridge(): Bridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { nativePrint?: Bridge }).nativePrint;
}

/** True when the app shell can open the system browser. */
export function canOpenExternally(): boolean {
  return typeof bridge()?.openExternal === "function";
}

/**
 * Route link clicks and window.open() through the app's openExternal while
 * running inside the desktop / Android app. A no-op in a normal browser.
 * Returns an uninstall function.
 */
export function installExternalLinks(): () => void {
  const b = bridge();
  if (typeof b?.openExternal !== "function") return () => {};
  const open = (url: string) => {
    try {
      void b.openExternal!(url);
    } catch {
      /* nothing else to do */
    }
  };

  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.hasAttribute("download")) return;
    const href = a.getAttribute("href") ?? "";
    if (!href || href.startsWith("#")) return;
    if (!shouldOpenExternally(href, window.location.href, a.target)) return;
    e.preventDefault();
    open(new URL(href, window.location.href).href);
  };

  const original = window.open.bind(window);
  window.open = ((url?: string | URL, target?: string, features?: string) => {
    const href = url ? String(url) : "";
    // Named windows (e.g. the print popup) are the app's own business.
    const newTab = !target || target === "_blank";
    if (href && newTab && shouldOpenExternally(href, window.location.href, "_blank")) {
      open(new URL(href, window.location.href).href);
      return null;
    }
    return original(url, target, features);
  }) as typeof window.open;

  document.addEventListener("click", onClick, true);
  return () => {
    document.removeEventListener("click", onClick, true);
    window.open = original;
  };
}
