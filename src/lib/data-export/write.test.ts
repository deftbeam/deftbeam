import { describe, expect, it } from "vitest";

import type { ExportSection } from "./types";
import { cleanRows, exportStream } from "./write";

async function* sections(list: ExportSection[]) {
  for (const section of list) yield section;
}

async function read(stream: ReadableStream<Uint8Array>) {
  return new Response(stream).text();
}

const header = {
  format: "kitewell-export",
  kind: "account",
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
      format: "kitewell-export",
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
