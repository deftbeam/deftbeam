import { cn } from "@/lib/utils";

/**
 * One topic on a settings page: its title and what it's for on the left, its controls on the
 * right, stacked when the card is narrow (a container query, so it follows the card's own width
 * whether or not the app's sidebar and the settings menu are open). `danger` marks the section
 * holding destructive actions; put it last on the page (docs/design.md, "Settings section").
 */
export function SettingsSection({
  title,
  description,
  tone = "default",
  children,
}: {
  title: string;
  description?: React.ReactNode;
  tone?: "default" | "danger";
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "@container/section rounded-xl bg-card text-sm text-card-foreground shadow-card ring-1",
        tone === "danger" ? "ring-destructive/30" : "ring-border/80 dark:ring-foreground/10",
      )}
    >
      <div className="grid gap-4 p-4 sm:p-6 @2xl/section:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] @2xl/section:gap-8">
        <div className="grid content-start gap-1">
          <h2
            className={cn(
              "font-heading text-base font-semibold",
              tone === "danger" && "text-destructive",
            )}
          >
            {title}
          </h2>
          {description && <div className="text-muted-foreground">{description}</div>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

/** A destructive action inside a danger section: what it does on the left, its button on the right. */
export function DangerAction({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
        <p className="font-medium">{title}</p>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}
