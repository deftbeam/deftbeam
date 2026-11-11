import { after } from "next/server";
import { z } from "zod";

import { analyticsEnabled, track } from "@/lib/analytics";
import { anonymousId, cleanPath, declinesTracking, referringDomain } from "@/lib/analytics/privacy";
import { hasOptedOut } from "@/lib/analytics/server";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { clientIp } from "@/lib/events/server";
import { createReportLimiter } from "@/lib/monitoring/rate-limit";

// Page views from the browser (features/analytics/components/page-views.tsx), sent on to the
// analytics service from the server, so no third-party script runs in the page and nothing is
// stored on the visitor's device. Public, so it's guarded: same origin only, small bodies, and
// a page a second per address on average.

const MAX_BODY = 2_000;
const allowed = createReportLimiter(60);

const pageView = z.object({
  path: z.string().max(2_000),
  referrer: z.string().max(2_000).optional(),
});

export async function POST(request: Request) {
  if (!analyticsEnabled(env) || declinesTracking(request.headers)) {
    return new Response(null, { status: 204 });
  }
  if (request.headers.get("origin") !== new URL(env.NEXT_PUBLIC_APP_URL).origin) {
    return new Response(null, { status: 403 });
  }
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });
  const ip = clientIp(request.headers);
  if (!allowed(ip ?? "unknown")) return new Response(null, { status: 429 });

  let body;
  try {
    body = pageView.parse(JSON.parse(text));
  } catch {
    return new Response(null, { status: 400 });
  }
  const path = cleanPath(body.path);
  if (!path) return new Response(null, { status: 400 });

  const session = await getSession();
  const userId = session?.user.id;
  if (userId && (await hasOptedOut(userId))) return new Response(null, { status: 204 });

  const distinctId =
    userId ??
    anonymousId({ ip, userAgent: request.headers.get("user-agent") }, env.BETTER_AUTH_SECRET);
  after(() =>
    track(
      {
        event: "$pageview",
        distinctId,
        anonymous: !userId,
        organizationId: session?.session.activeOrganizationId ?? undefined,
        properties: {
          $current_url: `${env.NEXT_PUBLIC_APP_URL}${path}`,
          $pathname: path,
          $referring_domain: referringDomain(body.referrer, env.NEXT_PUBLIC_APP_URL) ?? null,
        },
        at: new Date(),
      },
      env,
    ),
  );
  return new Response(null, { status: 204 });
}
