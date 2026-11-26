import { cn } from "@/lib/utils";

/**
 * The product mark: a kite diamond inside a rounded tile tinted with the active palette's brand
 * color. Shared by the public header/footer and the signed-in sidebar.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-xs",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-4.5">
        <path d="M16 4 26 15 16 28 6 15Z" fill="currentColor" />
      </svg>
    </span>
  );
}
