// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { NAVIGATION_START, type NavigationStart } from "@/lib/navigation-start";

import { ScrollToHash } from "../scroll-to-hash";

const scrolled = vi.fn();

beforeEach(() => {
  window.history.replaceState(null, "", "/dashboard");
  // jsdom has no CSS.escape and no layout: every element counts as visible.
  vi.stubGlobal("CSS", { escape: (id: string) => id });
  Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
  Element.prototype.scrollIntoView = scrolled;
});

afterEach(() => {
  cleanup();
  scrolled.mockReset();
  vi.unstubAllGlobals();
});

/** Follows a link (or goes back) to `url`; the browser ends up at `arrivesAt`. */
async function go(url: string, type: NavigationStart["type"] = "push", arrivesAt = url) {
  render(
    <>
      <ScrollToHash />
      <section id="notifications" />
    </>,
  );
  await act(async () => {
    window.history.replaceState(null, "", arrivesAt);
    window.dispatchEvent(new CustomEvent(NAVIGATION_START, { detail: { url, type } }));
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

it("goes to the section a link names", async () => {
  await go("/account#notifications");
  expect(scrolled).toHaveBeenCalledTimes(1);
});

it("stays put when a redirect led to another page", async () => {
  await go("/account#notifications", "push", "/sign-in?callbackUrl=%2Faccount");
  expect(scrolled).not.toHaveBeenCalled();
});

it("leaves back and forward to the browser", async () => {
  await go("/account#notifications", "traverse");
  expect(scrolled).not.toHaveBeenCalled();
});
