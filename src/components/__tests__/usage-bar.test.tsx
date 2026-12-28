// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { UsageBar } from "../usage-bar";

describe("UsageBar", () => {
  it("renders nothing for unlimited or non-positive limits", () => {
    const { container: a } = render(<UsageBar used={5} limit={Infinity} label="Projects" />);
    expect(a.firstChild).toBeNull();

    const { container: b } = render(<UsageBar used={5} limit={null} label="Projects" />);
    expect(b.firstChild).toBeNull();

    const { container: c } = render(<UsageBar used={5} limit={0} label="Projects" />);
    expect(c.firstChild).toBeNull();
  });

  it("renders primary tone below 80%, warning at 80-99%, and destructive at 100%+", () => {
    const { rerender } = render(<UsageBar used={640} limit={1000} label="API requests" />);
    const bar = screen.getByRole("progressbar", { name: "API requests" });
    expect(bar.getAttribute("aria-valuenow")).toBe("640");
    expect(bar.getAttribute("aria-valuemax")).toBe("1000");
    expect(bar.firstElementChild?.className).toContain("bg-primary");
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("64%");

    rerender(<UsageBar used={850} limit={1000} label="API requests" />);
    expect(bar.firstElementChild?.className).toContain("bg-warning");
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("85%");

    // Almost full is not full.
    rerender(<UsageBar used={999} limit={1000} label="API requests" />);
    expect(bar.firstElementChild?.className).toContain("bg-warning");
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("99%");

    rerender(<UsageBar used={1000} limit={1000} label="API requests" />);
    expect(bar.firstElementChild?.className).toContain("bg-destructive");

    rerender(<UsageBar used={1200} limit={1000} label="API requests" />);
    expect(bar.getAttribute("aria-valuenow")).toBe("1000");
    expect(bar.firstElementChild?.className).toContain("bg-destructive");
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("100%");
  });
});
