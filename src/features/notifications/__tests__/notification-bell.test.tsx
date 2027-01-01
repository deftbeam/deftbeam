// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { NotificationBell } from "../components/notification-bell";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/dashboard",
  useRouter: () => ({ refresh: () => {} }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const item = (name: string, read: boolean) => ({
  id: name,
  type: "invitationAccepted",
  data: { name, organization: "Acme" },
  readAt: read ? "2026-01-02T00:00:00Z" : null,
  createdAt: "2026-01-01T00:00:00Z",
});
const answer = (items: ReturnType<typeof item>[], readOnly = false) =>
  Response.json({ items, unread: 1, readOnly });

const pressBell = () =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name: /^Notif/ })));

/** Opens the bell; each request waits in `requests` until the test answers it. */
async function openBell() {
  const requests: { url: string; resolve: (r: Response) => void; reject: (e: Error) => void }[] =
    [];
  vi.stubGlobal("fetch", (url: string) => {
    return new Promise<Response>((resolve, reject) => requests.push({ url, resolve, reject }));
  });
  render(
    <NextIntlClientProvider locale="en" messages={core} timeZone="UTC">
      <NotificationBell />
    </NextIntlClientProvider>,
  );
  await pressBell();
  return requests;
}
const choose = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("radio", { name })));

it("doesn't say there's nothing unread before the unread ones have loaded", async () => {
  const requests = await openBell();
  await act(async () => requests.at(-1)!.resolve(answer([item("Ada", true)])));
  expect(screen.getByText("Ada joined Acme")).toBeTruthy();

  await choose("Unread");
  expect(requests.at(-1)!.url).toBe("/api/notifications?unread=1");
  expect(screen.queryByText(core.notifications.empty)).toBeNull();

  await act(async () => requests.at(-1)!.resolve(answer([item("Older", false)])));
  expect(screen.getByText(/Older joined Acme/)).toBeTruthy();
});

it("doesn't pass the unread ones off as all when loading fails", async () => {
  const requests = await openBell();
  await choose("Unread");
  await act(async () => requests.at(-1)!.resolve(answer([item("Older", false)])));
  await choose("All");
  await act(async () => requests.at(-1)!.reject(new TypeError("Failed to fetch")));
  expect(screen.getByText(core.notifications.loadFailed)).toBeTruthy();
  expect(screen.queryByText(/Older joined Acme/)).toBeNull();
});

it("ignores an answer for the filter that was left", async () => {
  const requests = await openBell();
  const all = requests.at(-1)!;
  await choose("Unread");
  await act(async () => requests.at(-1)!.resolve(answer([item("Older", false)])));
  await act(async () => all.resolve(answer([item("Newest", false)])));
  expect(screen.queryByText(/Newest joined Acme/)).toBeNull();
});

it("tries again when it's opened after loading failed", async () => {
  const requests = await openBell();
  await act(async () => requests.at(-1)!.reject(new TypeError("Failed to fetch")));
  expect(screen.getByText(core.notifications.loadFailed)).toBeTruthy();

  await pressBell();
  const before = requests.length;
  await pressBell();
  expect(requests).toHaveLength(before + 1);
  await act(async () => requests.at(-1)!.resolve(answer([item("Ada", false)])));
  expect(screen.getByText(/Ada joined Acme/)).toBeTruthy();
  expect(screen.queryByText(core.notifications.loadFailed)).toBeNull();
});

it("doesn't say the list failed to load when it was the other filter's", async () => {
  const requests = await openBell();
  await act(async () => requests.at(-1)!.resolve(answer([item("Ada", true)])));
  await choose("Unread");
  await act(async () => requests.at(-1)!.reject(new TypeError("Failed to fetch")));
  expect(screen.getByText(core.notifications.loadFailed)).toBeTruthy();

  await choose("All");
  expect(screen.getByText("Ada joined Acme")).toBeTruthy();
  expect(screen.queryByText(core.notifications.loadFailed)).toBeNull();
});

it("offers no marking as read while someone acts on the person's behalf", async () => {
  const requests = await openBell();
  await act(async () => requests.at(-1)!.resolve(answer([item("Ada", false)])));
  expect(screen.getByRole("button", { name: core.notifications.markAllRead })).toBeTruthy();

  await pressBell();
  await pressBell();
  await act(async () => requests.at(-1)!.resolve(answer([item("Ada", false)], true)));
  expect(screen.getByText(/Ada joined Acme/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: core.notifications.markAllRead })).toBeNull();
});
