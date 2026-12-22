import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { extractLinks, FAIL_NEXT_DIR, outboxStamp, writeToOutbox } from "../outbox";

describe("extractLinks", () => {
  it("finds each distinct http(s) link once, in order", () => {
    const text =
      "Open https://app.test/a?token=1 or (https://app.test/b). Again: https://app.test/a?token=1";
    expect(extractLinks(text)).toEqual(["https://app.test/a?token=1", "https://app.test/b"]);
  });

  it("returns an empty list when there are no links", () => {
    expect(extractLinks("no links here")).toEqual([]);
  });
});

describe("writeToOutbox", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "deftbeam-outbox-"));
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  it("writes one JSON file per email with its links, and no temp files", async () => {
    const email = {
      to: "ada@example.com",
      subject: "Confirm your email",
      html: "<p>hi</p>",
      text: "Confirm: http://localhost:3000/api/auth/verify-email?token=abc",
    };
    await writeToOutbox(email, dir);
    await writeToOutbox({ ...email, subject: "Second" }, dir);

    const files = (await readdir(dir)).sort();
    expect(files).toHaveLength(2);
    expect(files.every((file) => file.endsWith(".json"))).toBe(true);

    const first = JSON.parse(await readFile(path.join(dir, files[0]!), "utf8"));
    expect(first).toMatchObject({
      ...email,
      links: ["http://localhost:3000/api/auth/verify-email?token=abc"],
    });
    expect(Number.isNaN(Date.parse(first.sentAt))).toBe(false);
  });

  it("keeps an email's extra headers, such as List-Unsubscribe", async () => {
    const headers = {
      "List-Unsubscribe": "<http://localhost:3000/api/notifications/unsubscribe?token=t>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    };
    const file = await writeToOutbox(
      { to: "ada@example.com", subject: "Hi", html: "<p>hi</p>", text: "hi", headers },
      dir,
    );
    expect(JSON.parse(await readFile(file, "utf8")).headers).toEqual(headers);
  });

  it("logs the links even when the folder can't be written, and names the folder", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    // A file where the folder should be fails on every system, whoever runs the tests.
    const blocked = path.join(dir, "blocked");
    await writeFile(blocked, "");
    const link = "http://localhost:3000/api/auth/verify-email?token=abc";
    const email = { to: "ada@example.com", subject: "Hi", html: "<p>hi</p>", text: link };

    await expect(writeToOutbox(email, blocked)).rejects.toThrow(
      `Couldn't write the email to ${blocked}`,
    );
    expect(log).toHaveBeenCalledWith(expect.stringContaining(link));
  });

  it("fails once for an address with a fail-next marker, then delivers", async () => {
    const email = { to: "Ada@Example.com", subject: "Hi", html: "<p>hi</p>", text: "hi" };
    await mkdir(path.join(dir, FAIL_NEXT_DIR));
    await writeFile(path.join(dir, FAIL_NEXT_DIR, "ada@example.com"), "");

    await expect(writeToOutbox(email, dir)).rejects.toThrow("Simulated delivery failure");
    expect(await readdir(path.join(dir, FAIL_NEXT_DIR))).toEqual([]);
    await writeToOutbox(email, dir);
    expect((await readdir(dir)).filter((file) => file.endsWith(".json"))).toHaveLength(1);
  });

  // The e2e tests skip emails of earlier runs by name (e2e/support/outbox.ts), unopened.
  it("names files so that comparing names with outboxStamp() tells older emails apart", async () => {
    const email = { to: "ada@example.com", subject: "Hi", html: "<p>hi</p>", text: "hi" };
    const before = outboxStamp(new Date());
    const file = path.basename(await writeToOutbox(email, dir));
    const after = outboxStamp(new Date(Date.now() + 1));

    expect(file >= before).toBe(true);
    expect(file < after).toBe(true);
    expect(outboxStamp(new Date("2026-01-02T03:04:05.006Z"))).toBe("2026-01-02T03-04-05-006Z");
  });

  it("never looks for a marker outside its folder", async () => {
    await writeFile(path.join(dir, "keep"), "");
    const email = { to: "../keep", subject: "Hi", html: "<p>hi</p>", text: "hi" };
    await mkdir(path.join(dir, FAIL_NEXT_DIR));

    await writeToOutbox(email, dir);
    expect(await readdir(dir)).toContain("keep");
  });
});
