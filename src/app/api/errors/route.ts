import { z } from "zod";

import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { clientIp } from "@/lib/events/server";

// Errors the browser's error pages catch (lib/monitoring/client.ts), reported with the visitor's
// user and organization. Public, so it's guarded: same origin only, small bodies, and a few
// reports a minute per address. The limit is per server process, enough to stop a page in a
// loop or a script filling the error service.

const MAX_BODY = 16_000;
const PER_MINUTE = 10;
const recent = new Map<string, number[]>();

const browserError = z.object({
  name: z.string().max(200),
  message: z.string().max(2_000),
  stack: z.string().max(8_000).optional(),
  path: z.string().max(2_000).startsWith("/"),
});

function allowed(key: string, now = Date.now()) {
  const times = (recent.get(key) ?? []).filter((time) => now - time < 60_000);
  if (times.length >= PER_MINUTE) return false;
  recent.set(key, [...times, now]);
  // Forget quiet addresses so the map can't grow without end.
  if (recent.size > 10_000) recent.clear();
  return true;
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(env.NEXT_PUBLIC_APP_URL).origin) {
    return new Response(null, { status: 403 });
  }
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });
  if (!allowed(clientIp(request.headers) ?? "unknown")) {
    return new Response(null, { status: 429 });
  }

  let body;
  try {
    body = browserError.parse(JSON.parse(text));
  } catch {
    return new Response(null, { status: 400 });
  }

  const error = Object.assign(new Error(body.message), { name: body.name, stack: body.stack });
  const session = await getSession();
  await reportError(
    error,
    {
      source: "browser",
      request: { method: "GET", path: body.path },
      userId: session?.user.id,
      organizationId: session?.session.activeOrganizationId ?? undefined,
      email: session?.user.email,
    },
    env,
  );
  return new Response(null, { status: 204 });
}
