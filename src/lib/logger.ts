// The server's log: one JSON object per line in production, which Vercel, Docker and most log
// services can search by field (level, scope, organizationId, job...), and readable lines in
// development. Plain TypeScript with no `server-only`, so jobs and scripts use it too.

type Level = "info" | "warn" | "error";
export type LogFields = Record<string, unknown>;

/** An error as plain data, for a log line or an error report. */
export function serializeError(error: unknown) {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }
  return { name: "Error", message: String(error) };
}

function jsonLine(level: Level, scope: string, message: string, fields: LogFields) {
  const entry: LogFields = { time: new Date().toISOString(), level, scope, message };
  for (const [key, value] of Object.entries(fields)) {
    entry[key] = value instanceof Error ? serializeError(value) : value;
  }
  try {
    return JSON.stringify(entry);
  } catch {
    // A value that can't be serialized (a cycle) shouldn't lose the line.
    return JSON.stringify({ time: entry.time, level, scope, message });
  }
}

function write(level: Level, line: unknown[]) {
  if (level === "error") console.error(...line);
  else if (level === "warn") console.warn(...line);
  else console.info(...line);
}

/**
 * A logger for one part of the app (`createLogger("jobs")`). Pass an error as a field
 * (`{ error }`) to keep its stack.
 */
export function createLogger(scope: string, format?: "json" | "text") {
  const json = (format ?? (process.env.NODE_ENV === "production" ? "json" : "text")) === "json";
  const log =
    (level: Level) =>
    (message: string, fields: LogFields = {}) => {
      if (json) return write(level, [jsonLine(level, scope, message, fields)]);
      const { error, ...rest } = fields;
      const details = Object.entries(rest)
        .filter(([, value]) => value !== undefined)
        .map(
          ([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`,
        );
      write(level, [
        `[${scope}] ${message}${details.length ? ` (${details.join(", ")})` : ""}`,
        ...(error === undefined ? [] : [error]),
      ]);
    };
  return { info: log("info"), warn: log("warn"), error: log("error") };
}

export type Logger = ReturnType<typeof createLogger>;
