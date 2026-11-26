import {
  CheckCircle2Icon,
  FolderKanbanIcon,
  LayoutDashboardIcon,
  SettingsIcon,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { site } from "@/config/site";

export interface HeroPreviewLabels {
  workspace: string;
  planBadge: string;
  navDashboard: string;
  navProjects: string;
  navSettings: string;
  chartTitle: string;
  chartSeriesPrimary: string;
  chartSeriesSecondary: string;
  metricStatus: string;
  statTenants: string;
  statUptime: string;
  statSync: string;
  statSyncValue: string;
}

/**
 * Framed product preview shown below (or beside) the landing page hero. Built strictly from the
 * active palette's CSS tokens (`--chart-1`, `--chart-2`, `--primary`, `--card`) so switching
 * `theme.palette` or toggling dark mode updates the entire illustration automatically.
 */
export function HeroPreview({
  labels,
  compact = false,
}: {
  labels: HeroPreviewLabels;
  compact?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="w-full overflow-hidden rounded-2xl bg-card text-left shadow-float ring-1 ring-foreground/10"
    >
      {/* Browser window chrome */}
      <div className="flex items-center gap-3 border-b bg-muted/45 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-destructive/60" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-success/70" />
        </div>
        <div className="mx-auto flex max-w-xs flex-1 items-center justify-center rounded-md border bg-background/80 px-3 py-1 font-mono text-xs text-muted-foreground">
          app.{site.name.toLowerCase().replace(/[^a-z0-9]/g, "")}.dev/dashboard
        </div>
        <span className="hidden items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-0.5 text-xs font-medium text-success sm:inline-flex">
          <CheckCircle2Icon className="size-3.5" />
          {labels.metricStatus}
        </span>
      </div>

      {/* Simulated application body */}
      <div className={compact ? "p-4 sm:p-5" : "grid md:grid-cols-12"}>
        {!compact && (
          <div className="hidden border-r bg-sidebar p-4 md:col-span-3 md:flex md:flex-col md:gap-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrandMark className="size-6 rounded-md" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{site.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{labels.workspace}</p>
                </div>
              </div>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {labels.planBadge}
              </span>
            </div>

            <div className="grid gap-1 text-xs">
              <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-2.5 py-2 font-medium text-primary">
                <LayoutDashboardIcon className="size-3.5 shrink-0" />
                <span>{labels.navDashboard}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg px-2.5 py-2 text-muted-foreground">
                <span className="flex items-center gap-2">
                  <FolderKanbanIcon className="size-3.5 shrink-0" />
                  <span>{labels.navProjects}</span>
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] tabular-nums">12</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-muted-foreground">
                <SettingsIcon className="size-3.5 shrink-0" />
                <span>{labels.navSettings}</span>
              </div>
            </div>
          </div>
        )}

        <div className={compact ? "grid gap-4" : "grid gap-4 p-4 sm:p-6 md:col-span-9"}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">{labels.chartTitle}</p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-heading text-2xl font-semibold tracking-tight tabular-nums">
                  $28,450
                </span>
                <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success tabular-nums">
                  +24.5%
                </span>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-chart-1" />
                {labels.chartSeriesPrimary}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-chart-2" />
                {labels.chartSeriesSecondary}
              </span>
            </div>
          </div>

          {/* Dual-series area trend chart styled with the active palette's chart tokens */}
          <div className="rounded-xl border bg-muted/30 p-3 sm:p-4">
            <svg viewBox="0 0 520 132" className="h-28 w-full overflow-visible sm:h-32">
              <defs>
                <linearGradient id="hero-chart-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <line x1="0" y1="26" x2="520" y2="26" stroke="var(--border)" strokeDasharray="4 4" />
              <line x1="0" y1="68" x2="520" y2="68" stroke="var(--border)" strokeDasharray="4 4" />
              <line x1="0" y1="112" x2="520" y2="112" stroke="var(--border)" />
              <path
                d="M0,100 C75,92 135,76 210,64 C285,52 365,30 445,20 L520,10 L520,112 L0,112 Z"
                fill="url(#hero-chart-fill)"
              />
              <path
                d="M0,100 C75,92 135,76 210,64 C285,52 365,30 445,20 L520,10"
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="M0,106 C90,100 170,90 260,78 C350,66 435,54 520,40"
                fill="none"
                stroke="var(--chart-2)"
                strokeWidth="2"
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
              <circle
                cx="445"
                cy="20"
                r="4.5"
                fill="var(--card)"
                stroke="var(--chart-1)"
                strokeWidth="2.5"
              />
              <circle cx="520" cy="10" r="4.5" fill="var(--chart-1)" />
            </svg>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl bg-muted/35 p-3 ring-1 ring-foreground/8">
              <p className="text-xs text-muted-foreground">{labels.statTenants}</p>
              <p className="mt-1 font-heading text-base font-semibold tabular-nums sm:text-lg">
                1,284
              </p>
            </div>
            <div className="rounded-xl bg-muted/35 p-3 ring-1 ring-foreground/8">
              <p className="text-xs text-muted-foreground">{labels.statUptime}</p>
              <p className="mt-1 font-heading text-base font-semibold tabular-nums sm:text-lg">
                99.98%
              </p>
            </div>
            <div className="rounded-xl bg-muted/35 p-3 ring-1 ring-foreground/8">
              <p className="text-xs text-muted-foreground">{labels.statSync}</p>
              <p className="mt-1 font-heading text-base font-semibold text-cta sm:text-lg">
                {labels.statSyncValue}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
