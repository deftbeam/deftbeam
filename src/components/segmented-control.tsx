"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * One choice of a few, all in view, that changes what the page shows at once (monthly or yearly
 * prices). The browser's own radio buttons lie invisibly over each option, so arrow keys and
 * screen readers work as they do for any radio group. For a filter kept in the URL use
 * `FilterPills`; for a value a form saves, `NativeSelect`.
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onValueChange,
  className,
}: {
  /** Accessible `aria-label` for the group. */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onValueChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex rounded-xl border bg-muted/50 p-1", className)}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            "relative cursor-pointer rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
            // High contrast mode drops the ring and the chosen option's color.
            "forced-colors:has-focus-visible:outline-2 forced-colors:has-focus-visible:outline-offset-2 forced-colors:has-focus-visible:outline-[CanvasText]",
            option.value === value
              ? "bg-primary text-primary-foreground shadow-xs forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onValueChange(option.value)}
            // Otherwise a reload can restore the last choice here while the page is back to its
            // first one, and choosing it again does nothing.
            autoComplete="off"
            className="absolute inset-0 size-full cursor-pointer appearance-none rounded-lg outline-none"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
