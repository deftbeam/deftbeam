import postgres from "postgres";
import { describe, expect, it } from "vitest";

import { remoteHosts } from "../local-database.mjs";

// A client connects only when it's first queried.
const hostsOf = (url: string) => remoteHosts(postgres(url));

describe("remoteHosts", () => {
  it("accepts a database on this computer", () => {
    expect(hostsOf("postgres://app:secret@localhost:5432/app")).toEqual([]);
    expect(hostsOf("postgres://app:secret@127.0.0.1:5433/app")).toEqual([]);
    expect(hostsOf("postgres://app:secret@LOCALHOST:5432/app")).toEqual([]);
  });

  it("names every other host, whatever the user, database or first host is called", () => {
    expect(hostsOf("postgres://app:secret@db.example.com/app")).toEqual(["db.example.com"]);
    expect(hostsOf("postgres://localhost:secret@db.example.com/localhost")).toEqual([
      "db.example.com",
    ]);
    expect(hostsOf("postgres://app:secret@localhost:5432,db.example.com:5432/app")).toEqual([
      "db.example.com",
    ]);
  });
});
