// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { UsageBar } from "../usage-bar";

describe("UsageBar", () => {
  it.each([Infinity, null, 0, -1])("renders nothing for a limit of %s", (limit) => {
    const { container } = render(<UsageBar used={5} limit={limit} />);
    expect(container.firstChild).toBeNull();
  });

  it.each([
    [-5, "0%", "bg-primary"],
    [0, "0%", "bg-primary"],
    [640, "64%", "bg-primary"],
    [799, "79%", "bg-primary"],
    [800, "80%", "bg-warning"],
    // Almost full is not full.
    [999, "99%", "bg-warning"],
    // Full is what the plan allows; only above it is something wrong.
    [1000, "100%", "bg-warning"],
    [1200, "100%", "bg-destructive"],
  ])("shows %s of 1000 as %s in %s", (used, width, tone) => {
    const { container } = render(<UsageBar used={used} limit={1000} />);
    const bar = container.firstElementChild as HTMLElement;
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.style.width).toBe(width);
    expect(fill.className).toContain(tone);
    // The numbers beside it say the same.
    expect(bar.getAttribute("aria-hidden")).toBe("true");
  });
});
