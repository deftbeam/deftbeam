import { cn } from "@/lib/utils";

/**
 * Bounded desktop scroll container for tall tables and lists (200+ rows): keeps natural page
 * scrolling on phones, bounds height with a sticky table header on desktop (`lg:`), and lets wide
 * tables scroll horizontally without breaking sticky positioning on nested `Table` wrappers
 * (docs/design.md).
 */
export function TableScrollFrame({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-slot="table-scroll-frame"
      className={cn(
        "min-w-0 overflow-x-auto lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto [&_[data-slot=table-container]]:overflow-visible [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-card",
        className,
      )}
    >
      {children}
    </div>
  );
}
