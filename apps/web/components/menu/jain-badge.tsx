import { cn } from "@/lib/utils";

/** "Jain" pill: the dish can be made Jain (no onion, garlic or root veg). */
export function JainBadge({ className, size = "sm" }: { className?: string; size?: "xs" | "sm" }) {
  return (
    <span
      title="Jain option available"
      aria-label="Jain option available"
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border border-[#B7791F]/50 bg-[#FEF3C7] font-semibold uppercase tracking-wide text-[#8A5A00] dark:border-[#F6C35B]/40 dark:bg-[#F6C35B]/15 dark:text-[#F6C35B]",
        size === "xs" ? "px-1 py-px text-[8.5px] leading-none" : "px-1.5 py-0.5 text-[10px] leading-none",
        className,
      )}
    >
      Jain
    </span>
  );
}
