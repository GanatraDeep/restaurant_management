"use client";

import { FoodIcon } from "./food-icon";
import { iconForName, type FoodIconKey } from "@/lib/storefront/food-icons";
import { X } from "lucide-react";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { FONT_STACKS, onColor, type ThemeTokens } from "@/lib/storefront/templates";
import { cn } from "@/lib/utils";

/** CSS variables for a storefront theme (used by every storefront component). */
export function themeVars(t: ThemeTokens): CSSProperties {
  return {
    "--sf-primary": t.primary,
    "--sf-on-primary": onColor(t.primary),
    "--sf-accent": t.accent,
    "--sf-on-accent": onColor(t.accent),
    "--sf-bg": t.background,
    "--sf-surface": t.surface,
    "--sf-text": t.text,
    "--sf-muted": t.muted,
    "--sf-border": t.dark ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.09)",
    "--sf-soft": t.dark ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.035)",
    "--sf-radius": `${t.radius}px`,
    "--sf-font": FONT_STACKS[t.font],
    colorScheme: t.dark ? "dark" : "light",
  } as CSSProperties;
}

export function ThemeScope({ tokens, className, children }: { tokens: ThemeTokens; className?: string; children: ReactNode }) {
  return (
    <div
      style={{ ...themeVars(tokens), fontFamily: "var(--sf-font)" }}
      className={cn("bg-[var(--sf-bg)] text-[var(--sf-text)]", className)}
    >
      {children}
    </div>
  );
}

export function SfButton({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "accent" | "ghost" | "outline" }) {
  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-[var(--sf-radius)] px-4 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-[var(--sf-primary)] text-[var(--sf-on-primary)] hover:brightness-110",
        variant === "accent" && "bg-[var(--sf-accent)] text-[var(--sf-on-accent)] hover:brightness-105",
        variant === "outline" && "border border-[var(--sf-border)] bg-transparent hover:bg-[var(--sf-soft)]",
        variant === "ghost" && "bg-transparent hover:bg-[var(--sf-soft)]",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SfInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "w-full rounded-[calc(var(--sf-radius)*.7)] border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2.5 text-sm text-[var(--sf-text)] outline-none placeholder:text-[var(--sf-muted)] focus:border-[var(--sf-primary)]",
        props.className,
      )}
    />
  );
}

/**
 * A slide-in panel inside the theme scope (a portal would lose the theme's
 * CSS variables). Bottom sheet on phones, right panel on wider screens.
 */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch" role="dialog" aria-modal="true">
      <button aria-label="Close" className="absolute inset-0 bg-black/50 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className={cn(
          "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[calc(var(--sf-radius)+8px)] bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-2xl sm:h-full sm:max-h-none sm:rounded-none",
          wide ? "sm:max-w-xl" : "sm:max-w-md",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--sf-border)] px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-[var(--sf-soft)]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-[var(--sf-border)] px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
}

/** Veg / non-veg square mark (FSSAI style). */
export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      aria-label={veg ? "Veg" : "Non-veg"}
      title={veg ? "Veg" : "Non-veg"}
      className={cn("inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center border-[1.5px] bg-white", veg ? "border-green-600" : "border-red-700")}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", veg ? "bg-green-600" : "bg-red-700")} />
    </span>
  );
}

/** Dish photo, or a soft tile with a line icon for the dish. */
export function DishImage({
  src,
  icon,
  name,
  className,
}: {
  src?: string | null;
  icon?: FoodIconKey;
  name: string;
  className?: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- uploaded menu photo
    return <img src={src} alt={name} loading="lazy" className={cn("object-cover", className)} />;
  }
  return (
    <div
      aria-hidden
      className={cn(
        "flex items-center justify-center bg-[linear-gradient(135deg,color-mix(in_srgb,var(--sf-primary)_9%,var(--sf-surface)),color-mix(in_srgb,var(--sf-accent)_16%,var(--sf-surface)))]",
        className,
      )}
    >
      <FoodIcon name={icon ?? iconForName(name)} strokeWidth={1.25} className="h-[2.2em] w-[2.2em] text-[color-mix(in_srgb,var(--sf-primary)_70%,var(--sf-text))] opacity-80" />
    </div>
  );
}
