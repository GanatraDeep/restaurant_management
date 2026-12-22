"use client";

import { MessageSquarePlus, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const SPICE = ["Less spicy", "Medium spicy", "Extra spicy"];
const OTHER = ["No onion", "No garlic", "Jain", "Less oil"];
export const NOTE_MAX = 120;

const parts = (v: string) =>
  v
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

/**
 * "Less spicy", "No onion"…: one tap for the usual asks, or type anything.
 * Goes on the KOT under the item. Spice levels replace each other.
 */
export function ItemNote({
  value,
  onChange,
  addLabel = "Add note",
  placeholder = "Note for the kitchen",
  className,
}: {
  value: string;
  onChange: (note: string) => void;
  addLabel?: string;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const has = (chip: string) => parts(value).some((p) => p.toLowerCase() === chip.toLowerCase());
  const toggle = (chip: string) => {
    let list = parts(value);
    if (has(chip)) {
      list = list.filter((p) => p.toLowerCase() !== chip.toLowerCase());
    } else {
      if (SPICE.includes(chip)) list = list.filter((p) => !SPICE.some((s) => s.toLowerCase() === p.toLowerCase()));
      list.push(chip);
    }
    onChange(list.join(", ").slice(0, NOTE_MAX));
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "flex max-w-full items-center gap-1 text-left text-[11px] font-medium",
          value ? "text-foreground" : "text-primary hover:underline",
          className,
        )}
      >
        <MessageSquarePlus className="h-3 w-3 shrink-0" />
        <span className="truncate">{value || addLabel}</span>
      </button>
    );
  }

  return (
    <div className={cn("flex flex-col gap-1.5 pt-1", className)}>
      <div className="flex items-center gap-1">
        <input
          autoFocus
          value={value}
          maxLength={NOTE_MAX}
          placeholder={placeholder}
          aria-label="Note for the kitchen"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && setOpen(false)}
          className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
        />
        <button
          type="button"
          aria-label="Done"
          onClick={() => setOpen(false)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {[...SPICE, ...OTHER].map((chip) => (
          <button
            key={chip}
            type="button"
            aria-pressed={has(chip)}
            onClick={() => toggle(chip)}
            className={cn(
              "h-6 rounded-full border px-2 text-[11px] font-medium transition-colors",
              has(chip)
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {chip}
          </button>
        ))}
      </div>
    </div>
  );
}
