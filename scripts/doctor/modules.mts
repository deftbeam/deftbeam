import type { Env } from "../../src/lib/env/schema";

import { analyticsDoctor } from "./analytics.mjs";
import { monitoringDoctor } from "./monitoring.mjs";

/** How a module's checks report what they find (the doctor's own ok, warn and fail). */
export type Report = {
  ok: (label: string, detail?: string) => void;
  warn: (label: string, fix: string) => void;
  fail: (label: string, fix: string) => void;
};

/** What a module adds to `pnpm dev:doctor`. */
export type DoctorModule = {
  /** Names of the sign-in providers it enabled. */
  signInProviders?: (env: Env) => string[];
  /** How to describe each payment provider it adds. */
  billingProviders?: Record<string, (env: Env) => string>;
  /** Checks of its own, run after the others. */
  check?: (env: Env, report: Report) => void | Promise<void>;
  /** What it needs in production, for `pnpm dev:doctor --production`. */
  production?: (env: Env, report: Report) => void;
};

export const doctorModules: DoctorModule[] = [monitoringDoctor, analyticsDoctor];
