import { describe, expect, it } from "vitest";

import type { ExportSection } from "../types";
import { cleanRows, exportResponse, exportStream, fileSlug, sectionsFor } from "../write";

async function* sections(list: ExportSection[]) {
  for (const section of list) yield section;
}

async function read(stream: ReadableStream<Uint8Array>) {
  return new Response(stream).text();
}

const header = {
  format: "deftbeam-export",
  kind: "account" as const,
  exportedAt: new Date("2026-11-11T08:00:00Z"),
};

describe("exportStream", () => {
  it("writes one JSON document with the header and every section", async () => {
    const text = await read(
      exportStream(
        header,
        sections([
          { name: "profile", rows: [{ name: "Ada", createdAt: new Date("2026-01-02T00:00:00Z") }] },
          { name: "sessions", rows: [] },
        ]),
      ),
    );
    expect(JSON.parse(text)).toEqual({
      format: "deftbeam-export",
      version: 1,
      kind: "account",
      exportedAt: "2026-11-11T08:00:00.000Z",
      sections: {
        profile: [{ name: "Ada", createdAt: "2026-01-02T00:00:00.000Z" }],
        sessions: [],
      },
    });
  });

  it("is valid JSON with no sections", async () => {
    expect(JSON.parse(await read(exportStream(header, sections([]))))).toMatchObject({
      sections: {},
    });
  });

  it("fails the stream when a section fails, so a cut-off file isn't taken for whole", async () => {
    async function* failing() {
      yield { name: "profile", rows: [] };
      throw new Error("database unavailable");
    }
    await expect(read(exportStream(header, failing()))).rejects.toThrow();
  });
});

describe("cleanRows", () => {
  it("drops secret fields wherever they appear", () => {
    expect(
      cleanRows([
        {
          providerId: "credential",
          password: "$argon2id$hash",
          accessToken: "ya29.token",
          nested: { refreshToken: "r", kept: "yes", list: [{ secret: "s", value: 1 }] },
        },
      ]),
    ).toEqual([{ providerId: "credential", nested: { kept: "yes", list: [{ value: 1 }] } }]);
  });
});

describe("exportResponse", () => {
  it("names the file after the product, the kind and the organization, and isn't cached", async () => {
    const response = exportResponse(
      "Kite Well",
      "organization",
      sectionsFor([{ name: "members", rows: async (id) => [{ organization: id }] }], "org-1"),
      "Acme Inc.",
    );
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="kite-well-organization-acme-inc-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const file = JSON.parse(await response.text());
    expect(file).toMatchObject({
      format: "kite-well-export",
      kind: "organization",
      sections: { members: [{ organization: "org-1" }] },
    });
  });

  it("leaves the name out of a person's file", () => {
    const response = exportResponse("Deftbeam", "account", sectionsFor([], "user-1"));
    expect(response.headers.get("content-disposition")).toMatch(
      /filename="deftbeam-account-\d{4}-\d{2}-\d{2}\.json"/,
    );
  });
});

describe("fileSlug", () => {
  it("keeps letters and digits, joined by single dashes", () => {
    expect(fileSlug("  Acme, Inc. (EU) 2 ")).toBe("acme-inc-eu-2");
    expect(fileSlug("北京")).toBe("");
  });
});
