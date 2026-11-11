import { z } from "zod";

import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { clientIp } from "@/lib/events/server";
import { createReportLimiter } from "@/lib/monitoring/rate-limit";

// What the Content Security Policy blocked, as browsers report it (the policy's report-uri,
// lib/monitoring/csp.ts), reported as a warning like an error. Browsers send these reports
// themselves, without the page's origin, so they're checked by the page they name instead.

const MAX_BODY = 16_000;
const allowed = createReportLimiter();

const cspReport = z.object({
  "csp-report": z.object({
    "document-uri": z.string().max(2_000),
    "blocked-uri": z.string().max(2_000).optional(),
    "effective-directive": z.string().max(100).optional(),
    "violated-directive": z.string().max(500).optional(),
    "source-file": z.string().max(2_000).optional(),
    "line-number": z.number().optional(),
  }),
});

/** A URL without its query and fragment, which may hold tokens; `inline`, `eval` as they are. */
function withoutQuery(value: string) {
  if (!URL.canParse(value)) return value;
  const url = new URL(value);
  return `${url.origin}${url.pathname}`;
}

// Extensions inject their own scripts and styles; what the policy blocks there isn't the app's.
const EXTENSION = /^(chrome|moz|safari(-web)?|ms-browser)-extension:/;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });
  if (!allowed(clientIp(request.headers) ?? "unknown")) {
    return new Response(null, { status: 429 });
  }

  let report;
  try {
    report = cspReport.parse(JSON.parse(text))["csp-report"];
  } catch {
    return new Response(null, { status: 400 });
  }
  const page = URL.canParse(report["document-uri"]) ? new URL(report["document-uri"]) : null;
  const blocked = report["blocked-uri"] ?? "";
  if (
    page?.origin !== new URL(env.NEXT_PUBLIC_APP_URL).origin ||
    EXTENSION.test(blocked) ||
    EXTENSION.test(report["source-file"] ?? "")
  ) {
    return new Response(null, { status: 204 });
  }

  const directive = report["effective-directive"] ?? report["violated-directive"] ?? "unknown";
  const source = report["source-file"]
    ? ` from ${withoutQuery(report["source-file"])}:${report["line-number"] ?? "?"}`
    : "";
  const error = new Error(
    `The Content Security Policy blocked ${withoutQuery(blocked) || "a resource"} (${directive})${source}`,
  );
  error.name = "CspViolation";
  error.stack = undefined;
  await reportError(
    error,
    {
      source: "browser",
      level: "warning",
      request: { method: "GET", path: `${page.pathname}${page.search}` },
    },
    env,
  );
  return new Response(null, { status: 204 });
}
