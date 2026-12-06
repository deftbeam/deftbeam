import { describe, expect, it } from "vitest";

import {
  buildVolumePlan,
  EMPTY_ORGANIZATION,
  seedId,
  seededRandom,
  VOLUME_EMAIL_DOMAIN,
  VOLUME_ORGANIZATION,
} from "../seed-volume.mjs";

const accounts = {
  owner: "u-owner",
  admin: "u-admin",
  billing: "u-billing",
  member: "u-member",
  viewer: "u-viewer",
};
const now = new Date("2026-11-28T12:00:00Z");
const plan = buildVolumePlan({ accounts, now });
const organizationNamed = (name: string) => plan.organizations.find((row) => row.name === name)!;
const northwind = organizationNamed(VOLUME_ORGANIZATION);
const inNorthwind = <T extends { organizationId: string }>(rows: T[]) =>
  rows.filter((row) => row.organizationId === northwind.id);

describe("seedId", () => {
  it("is stable and looks like a random UUID", () => {
    expect(seedId("project:northwind:1")).toBe(seedId("project:northwind:1"));
    expect(seedId("project:northwind:1")).not.toBe(seedId("project:northwind:2"));
    expect(seedId("x")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("seededRandom", () => {
  it("repeats its sequence for the same seed", () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("buildVolumePlan", () => {
  it("is the same on every run, apart from times", () => {
    const again = buildVolumePlan({ accounts, now: new Date("2027-03-01T00:00:00Z") });
    const shape = (p: typeof plan) => ({
      people: p.people.map(({ id, name, email }) => [id, name, email]),
      projects: p.projects.map(({ id, name, organizationId }) => [id, name, organizationId]),
      members: p.members.map(({ id, role }) => [id, role]),
    });
    expect(shape(again)).toEqual(shape(plan));
  });

  it("gives the volume organization enough rows to page through", () => {
    // Every list's page size is 25 or 50: these fill several pages.
    expect(inNorthwind(plan.members)).toHaveLength(65);
    expect(inNorthwind(plan.projects)).toHaveLength(250);
    expect(inNorthwind(plan.invitations)).toHaveLength(35);
    expect(plan.notifications.filter((row) => row.userId === accounts.owner).length).toBe(150);
  });

  it("puts the demo accounts in it in their roles, and every role among the rest", () => {
    for (const [role, userId] of Object.entries(accounts)) {
      expect(inNorthwind(plan.members)).toContainEqual(expect.objectContaining({ userId, role }));
    }
    const roles = new Set(inNorthwind(plan.members).map((row) => row.role));
    expect([...roles].sort()).toEqual(["admin", "billing", "member", "owner", "viewer"]);
  });

  it("has expired and open invitations", () => {
    const invitations = inNorthwind(plan.invitations);
    const open = invitations.filter((row) => row.expiresAt > now);
    expect(open.length).toBeGreaterThan(0);
    expect(open.length).toBeLessThan(invitations.length);
  });

  it("leaves the empty organization empty but for its owner", () => {
    const empty = organizationNamed(EMPTY_ORGANIZATION);
    expect(plan.members.filter((row) => row.organizationId === empty.id)).toEqual([
      expect.objectContaining({ userId: accounts.owner, role: "owner" }),
    ]);
    expect(plan.projects.filter((row) => row.organizationId === empty.id)).toEqual([]);
  });

  it("adds hundreds of other tenants the demo user can't see", () => {
    const mine = new Set(
      plan.members.filter((row) => row.userId === accounts.owner).map((row) => row.organizationId),
    );
    expect(plan.organizations.length - mine.size).toBeGreaterThanOrEqual(200);
    expect(plan.people.length).toBeGreaterThanOrEqual(200);
  });

  it("never repeats an ID, an email, a slug or a membership", () => {
    const unique = (values: string[]) => new Set(values).size === values.length;
    expect(unique(plan.people.map((row) => row.email))).toBe(true);
    expect(unique(plan.organizations.map((row) => row.slug))).toBe(true);
    expect(unique(plan.members.map((row) => `${row.organizationId}:${row.userId}`))).toBe(true);
    for (const rows of [
      plan.people,
      plan.organizations,
      plan.members,
      plan.projects,
      plan.invitations,
      plan.notifications,
    ]) {
      expect(unique(rows.map((row) => row.id))).toBe(true);
    }
  });

  it("uses only reserved addresses and gives every organization one owner or more", () => {
    expect(plan.people.every((row) => row.email.endsWith(`@${VOLUME_EMAIL_DOMAIN}`))).toBe(true);
    for (const organization of plan.organizations) {
      expect(
        plan.members.some((row) => row.organizationId === organization.id && row.role === "owner"),
      ).toBe(true);
    }
  });

  it("dates everything in the past, and projects by members of their organization", () => {
    for (const rows of [plan.people, plan.organizations, plan.members, plan.projects]) {
      expect(rows.every((row) => row.createdAt <= now)).toBe(true);
    }
    const memberships = new Set(plan.members.map((row) => `${row.organizationId}:${row.userId}`));
    expect(
      plan.projects.every((row) => memberships.has(`${row.organizationId}:${row.createdById}`)),
    ).toBe(true);
  });
});
