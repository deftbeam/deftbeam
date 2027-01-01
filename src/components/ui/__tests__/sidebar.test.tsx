// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import core from "@/i18n/messages/en/core.json";

import { parseSidebarCookie, Sidebar, SidebarProvider, SidebarTrigger } from "../sidebar";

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

/** Runs the server HTML's inline scripts, as the browser does while reading the page. */
function runInlineScripts(container: HTMLElement) {
  for (const script of container.querySelectorAll("script")) {
    Object.defineProperty(document, "currentScript", { value: script, configurable: true });
    new Function(script.textContent)();
  }
  Reflect.deleteProperty(document, "currentScript");
}

describe("SidebarProvider cookie persistence", () => {
  it.each([
    ["false", "collapsed", "icon"],
    ["true", "expanded", ""],
  ])("shows the state saved as %s before React hydrates", async (saved, state, collapsible) => {
    const ui = (
      <NextIntlClientProvider locale="en" messages={core}>
        <SidebarProvider>
          <Sidebar collapsible="icon">Links</Sidebar>
          <SidebarTrigger />
        </SidebarProvider>
      </NextIntlClientProvider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(ui);
    document.body.appendChild(container);
    document.cookie = `sidebar_state=${saved}; path=/`;
    const sidebar = container.querySelector<HTMLElement>('[data-slot="sidebar"]')!;
    const trigger = container.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]')!;

    runInlineScripts(container);
    expect(sidebar.dataset).toMatchObject({ state, collapsible });
    expect(trigger.dataset.state).toBe(state);

    // And hydrating keeps it, without a mismatch or a script left behind for React to rebuild.
    const errors: unknown[] = [];
    const consoleError = vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args);
    });
    const root = await act(async () =>
      hydrateRoot(container, ui, { onRecoverableError: (error) => errors.push(error) }),
    );
    expect(errors).toEqual([]);
    expect(sidebar.dataset).toMatchObject({ state, collapsible });
    expect(trigger.dataset.state).toBe(state);
    expect(container.querySelector("script")).toBeNull();

    await act(async () => root.unmount());
    consoleError.mockRestore();
    container.remove();
  });

  // The top bar's button hydrates before the sidebar, which streams in: a click in between changes
  // the state while the sidebar still has what the script gave it.
  it.each([
    ["false", "true", "expanded", ""],
    ["true", "false", "collapsed", "icon"],
  ])(
    "follows a change from %s to %s made before it hydrates",
    async (saved, now, state, collapsible) => {
      const ui = (
        <NextIntlClientProvider locale="en" messages={core}>
          <SidebarProvider>
            <Sidebar collapsible="icon">Links</Sidebar>
            <SidebarTrigger />
          </SidebarProvider>
        </NextIntlClientProvider>
      );
      const container = document.createElement("div");
      container.innerHTML = renderToString(ui);
      document.body.appendChild(container);
      document.cookie = `sidebar_state=${saved}; path=/`;
      runInlineScripts(container);
      document.cookie = `sidebar_state=${now}; path=/`;

      const root = await act(async () => hydrateRoot(container, ui));
      const sidebar = container.querySelector<HTMLElement>('[data-slot="sidebar"]')!;
      const trigger = container.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]')!;
      expect(sidebar.dataset).toMatchObject({ state, collapsible });
      expect(trigger.dataset.state).toBe(state);

      await act(async () => root.unmount());
      container.remove();
    },
  );

  it("starts in the saved state when React renders it without server HTML", () => {
    document.cookie = "sidebar_state=false; path=/";
    const states: (string | undefined)[] = [];
    render(
      <NextIntlClientProvider locale="en" messages={core}>
        <SidebarProvider>
          <SidebarTrigger ref={(node) => void states.push(node?.dataset.state)} />
        </SidebarProvider>
      </NextIntlClientProvider>,
    );
    expect(states[0]).toBe("collapsed");
  });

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
