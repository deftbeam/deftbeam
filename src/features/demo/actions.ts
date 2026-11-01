"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { supportedLocale } from "@/i18n/locale";
import { signInDemoOwner } from "@/lib/auth/demo";
import { env } from "@/lib/env";
import { clientIp } from "@/lib/events/server";

import { sandboxRefusal } from "./limits";
import { createSandbox, sandboxCounts, visitorKey } from "./sandbox";

export type StartDemoState = { status: "idle" } | { status: "error"; message: string };

/**
 * Starts a private sandbox for the visitor and signs them into it. The limits are checked without
 * a lock: two simultaneous clicks may both pass, which only matters at the margin of a limit that
 * exists to stop floods.
 */
export async function startDemo(): Promise<StartDemoState> {
  if (!env.DEMO_MODE) notFound();
  const now = new Date();
  const visitor = visitorKey(clientIp(await headers()));
  const refusal = sandboxRefusal(await sandboxCounts(visitor, now));
  if (refusal) {
    const t = await getTranslations("demo.start");
    return { status: "error", message: t(refusal) };
  }

  const owner = await createSandbox({ visitor, locale: supportedLocale(await getLocale()), now });
  await signInDemoOwner(owner);
  redirect("/dashboard");
}
