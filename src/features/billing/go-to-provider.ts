import "server-only";

import { redirect } from "next/navigation";

import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

const log = createLogger("billing");

/**
 * Sends the person to the payment provider's checkout or portal. When the provider refuses to open
 * it (a price archived in its dashboard, a key without access to it), they're sent back to
 * `back` with `?checkout=failed`, whose page says nothing was charged, and the error is logged
 * and reported for whoever runs the app, instead of an error page. For Server Actions; a module
 * of its own so every feature that sells something uses it (a "use server" file exports only
 * actions).
 */
export async function goToProvider(
  { page, organizationId, back }: { page: string; organizationId: string; back: string },
  open: () => Promise<{ url: string }>,
): Promise<never> {
  let url: string;
  try {
    ({ url } = await open());
  } catch (error) {
    log.error(`the payment provider didn't open its ${page}`, { organizationId, error });
    await reportError(
      error,
      { source: "request", request: { method: "POST", path: new URL(back).pathname } },
      env,
    );
    redirect(`${back}${back.includes("?") ? "&" : "?"}checkout=failed`);
  }
  redirect(url);
}
