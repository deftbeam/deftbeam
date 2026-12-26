// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { parseSidebarCookie, SidebarProvider, SidebarTrigger } from "../sidebar";

// jsdom doesn't implement matchMedia (used by useIsCompact).
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
});

afterEach(() => {
  cleanup();
  document.cookie = "sidebar_state=; path=/; max-age=0";
});

describe("parseSidebarCookie", () => {
  it("reads true and false values from a cookie string", () => {
    expect(parseSidebarCookie("sidebar_state=false")).toBe(false);
    expect(parseSidebarCookie("a=1; sidebar_state=true; b=2")).toBe(true);
    expect(parseSidebarCookie("a=1; sidebar_state=false; b=2")).toBe(false);
  });

  it("ignores missing, unrelated, or invalid values", () => {
    expect(parseSidebarCookie(null)).toBeNull();
    expect(parseSidebarCookie(undefined)).toBeNull();
    expect(parseSidebarCookie("")).toBeNull();
    expect(parseSidebarCookie("other_sidebar_state=false")).toBeNull();
    expect(parseSidebarCookie("sidebar_state=maybe")).toBeNull();
  });
});

describe("SidebarProvider cookie persistence", () => {
  it("restores collapsed state after hydrating from server HTML with sidebar_state=false", async () => {
    const ui = (
      <NextIntlClientProvider locale="en" messages={core}>
        <SidebarProvider>
          <SidebarTrigger />
        </SidebarProvider>
      </NextIntlClientProvider>
    );
    const html = renderToString(ui);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    document.cookie = "sidebar_state=false; path=/";

    const errors: unknown[] = [];
    const root = await act(async () =>
      hydrateRoot(container, ui, {
        onRecoverableError: (error) => errors.push(error),
      }),
    );

    expect(errors).toEqual([]);
    expect(screen.getByRole("button", { name: "Toggle sidebar" }).getAttribute("data-state")).toBe(
      "collapsed",
    );

    await act(async () => root.unmount());
    container.remove();
  });

  it("renders expanded when no cookie is set", () => {
    render(
      <NextIntlClientProvider locale="en" messages={core}>
        <SidebarProvider>
          <SidebarTrigger />
        </SidebarProvider>
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("button", { name: "Toggle sidebar" }).getAttribute("data-state")).toBe(
      "expanded",
    );
  });
});
