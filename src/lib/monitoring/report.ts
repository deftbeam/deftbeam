import type { ErrorContext } from "../errors";

// Builds what's sent about an error: its type, message and stack frames, with sensitive values
// taken out. Never included: request headers, cookies, bodies, passwords or tokens. Email
// addresses only with ERROR_REPORTING_PII=true.

export type StackFrame = {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  inApp: boolean;
};

export type ErrorReport = {
  /** 32 lowercase hex characters, as Sentry requires. */
  id: string;
  time: Date;
  level: "fatal" | "error" | "warning";
  source: ErrorContext["source"];
  environment: string;
  release?: string;
  /** The error and its causes, the oldest cause first. */
  exceptions: { type: string; message: string; frames: StackFrame[] }[];
  request?: NonNullable<ErrorContext["request"]>;
  job?: ErrorContext["job"];
  user?: { id?: string; organizationId?: string; email?: string };
  digest?: string;
  alert?: string;
};

export type ReportSettings = {
  pii: boolean;
  environment: string;
  release?: string;
};

const MAX_FRAMES = 50;
const MAX_CAUSES = 5;
const MAX_MESSAGE = 2_000;
const SENSITIVE_PARAM =
  /token|code|secret|password|passwd|key|signature|sig|session|auth|state|email|otp|ticket/i;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

/** The path with the values of query parameters that may hold secrets replaced. */
export function scrubPath(path: string): string {
  // Appended to an origin rather than resolved against one: a browser can report "//host ..."
  // (/api/errors), which resolving reads as another host, and throws on when that host is invalid.
  const url = new URL(`http://x${path.startsWith("/") ? "" : "/"}${path}`);
  for (const key of [...url.searchParams.keys()]) {
    if (SENSITIVE_PARAM.test(key)) url.searchParams.set(key, "[filtered]");
  }
  return `${url.pathname}${url.search.replaceAll("%5Bfiltered%5D", "[filtered]")}`;
}

/** Text with email addresses replaced, unless reports may include them. */
export function scrubText(text: string, pii: boolean): string {
  return pii ? text : text.replace(EMAIL, "[email]");
}

/**
 * Frames from a stack trace, the oldest call first, as Sentry wants: V8's ("at fn (file:1:2)",
 * Node.js and Chromium) and Firefox's and Safari's ("fn@file:1:2").
 */
export function parseStack(stack: string | undefined): StackFrame[] {
  if (!stack) return [];
  const frames: StackFrame[] = [];
  for (const line of stack.split("\n")) {
    const match =
      /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line) ??
      /^\s*(.*?)@(.+?):(\d+):(\d+)$/.exec(line);
    if (!match) continue;
    const [, fn, filename, lineno, colno] = match;
    frames.push({
      function: fn ? fn.replace(/^async /, "") : undefined,
      filename,
      lineno: Number(lineno),
      colno: Number(colno),
      inApp: !/node_modules|^node:|^internal\//.test(filename!),
    });
  }
  // Keep the frames nearest the error when there are too many.
  return frames.slice(0, MAX_FRAMES).reverse();
}

function exceptionsOf(error: unknown, pii: boolean) {
  const chain: ErrorReport["exceptions"] = [];
  let current: unknown = error;
  while (current !== undefined && current !== null && chain.length < MAX_CAUSES) {
    if (current instanceof Error) {
      chain.push({
        type: current.name,
        message: scrubText(current.message.slice(0, MAX_MESSAGE), pii),
        frames: parseStack(current.stack),
      });
      current = current.cause;
    } else {
      chain.push({
        type: "Error",
        message: scrubText(String(current).slice(0, MAX_MESSAGE), pii),
        frames: [],
      });
      current = undefined;
    }
  }
  return chain.reverse();
}

export function buildReport(
  error: unknown,
  context: ErrorContext,
  settings: ReportSettings,
): ErrorReport {
  const user =
    context.userId || context.organizationId
      ? {
          id: context.userId,
          organizationId: context.organizationId,
          email: settings.pii ? context.email : undefined,
        }
      : undefined;
  return {
    id: crypto.randomUUID().replaceAll("-", ""),
    time: new Date(),
    level: context.level ?? "error",
    source: context.source,
    environment: settings.environment,
    release: settings.release,
    exceptions: exceptionsOf(error, settings.pii),
    request: context.request && {
      ...context.request,
      path: scrubText(scrubPath(context.request.path), settings.pii),
    },
    job: context.job,
    user,
    digest: context.digest,
    alert: context.alert,
  };
}
