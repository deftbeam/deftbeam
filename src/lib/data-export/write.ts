import type { ExportRow, ExportSection, ExportValue } from "./types";

// Writes an export as one JSON file, section by section, so a large export streams instead of
// being built in memory. Plain TypeScript: unit-tested on its own.

/**
 * Field names that hold secrets in any table. Each section picks its fields one by one; this is
 * the second line of defense, dropping such a field wherever it appears, however deep.
 */
export const SECRET_FIELDS = new Set([
  "password",
  "token",
  "accessToken",
  "refreshToken",
  "idToken",
  "secret",
  "backupCodes",
  "keyHash",
  "tokenHash",
  "publicKey",
  "credentialID",
  "key",
]);

function clean(value: ExportValue): ExportValue {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([field]) => !SECRET_FIELDS.has(field))
        .map(([field, inner]) => [field, clean(inner)]),
    );
  }
  return value;
}

/** A section's rows as written: dates as text, secret fields dropped. */
export function cleanRows(rows: ExportRow[]): ExportRow[] {
  return rows.map((row) => clean(row) as ExportRow);
}

export type ExportHeader = {
  /** What this file is, as `<product>-export`; the product's name from src/config/site.ts. */
  format: string;
  /** `account` or `organization`. */
  kind: string;
  exportedAt: Date;
};

/** Version of the file's layout; it changes only when a reader would have to change too. */
export const EXPORT_VERSION = 1;

/**
 * The export file as a stream: the header, then `"sections": { name: [rows] }`, each section
 * written as soon as it's read. A section that fails ends the stream with an error, so a broken
 * file is never mistaken for a complete one.
 */
export function exportStream(header: ExportHeader, sections: AsyncIterable<ExportSection>) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const opening = JSON.stringify({
        format: header.format,
        version: EXPORT_VERSION,
        kind: header.kind,
        exportedAt: header.exportedAt.toISOString(),
      });
      controller.enqueue(encoder.encode(`${opening.slice(0, -1)},"sections":{`));
      try {
        let first = true;
        for await (const section of sections) {
          const body = `${JSON.stringify(section.name)}:${JSON.stringify(cleanRows(section.rows))}`;
          controller.enqueue(encoder.encode(`${first ? "" : ","}${body}`));
          first = false;
        }
        controller.enqueue(encoder.encode("}}\n"));
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}
