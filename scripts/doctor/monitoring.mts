import { envelopeUrl } from "../../src/lib/monitoring/sentry";

import type { DoctorModule } from "./modules.mjs";

// Error reporting's part of `pnpm dev:doctor` (docs/monitoring.md).
export const monitoringDoctor: DoctorModule = {
  check(env, { ok, fail }) {
    if (env.ERROR_REPORTING === "sentry") {
      try {
        envelopeUrl(env.SENTRY_DSN!);
        ok("Error reporting", `Sentry${env.ERROR_REPORTING_PII ? ", with email addresses" : ""}`);
      } catch {
        fail(
          "SENTRY_DSN has no key or project ID",
          "Copy the DSN from Sentry's project settings > Client Keys (docs/monitoring.md).",
        );
      }
    } else {
      ok("Error reporting", `${env.ERROR_REPORTING}: errors stay in this computer's log`);
    }
  },
  production(env, { ok, warn }) {
    if (env.ERROR_REPORTING === "sentry") {
      ok("Error reporting", "Sentry");
    } else {
      warn(
        `ERROR_REPORTING=${env.ERROR_REPORTING} in production`,
        "Errors will reach only the server's log. Set ERROR_REPORTING=sentry and SENTRY_DSN to hear about them (docs/monitoring.md).",
      );
    }
  },
};
