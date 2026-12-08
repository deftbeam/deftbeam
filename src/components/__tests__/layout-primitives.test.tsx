import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    className,
    children,
  }: {
    href: string;
    className?: string;
    children: React.ReactNode;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { PageHeader } from "../page-header";
import { TableScrollFrame } from "../table-scroll-frame";

describe("PageHeader", () => {
  it("renders title, string description, back link and actions", () => {
    const html = renderToStaticMarkup(
      <PageHeader
        backHref="/dashboard"
        backLabel="Back to dashboard"
        title="Invoices"
        description="Manage billing records"
        actions={<button type="button">New invoice</button>}
      />,
    );
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain("Back to dashboard");
    expect(html).toContain("<h1 ");
    expect(html).toContain("Invoices</h1>");
    expect(html).toContain("Manage billing records</p>");
    expect(html).toContain("New invoice</button>");
  });

  it("renders custom description nodes without wrapping them in an extra paragraph", () => {
    const html = renderToStaticMarkup(
      <PageHeader title="Projects" description={<p data-testid="usage-projects">3 of 5 used</p>} />,
    );
    expect(html).toContain('data-testid="usage-projects"');
    expect(html).not.toContain("<p><p");
    expect(html).not.toContain("<a ");
  });
});

describe("TableScrollFrame", () => {
  it("applies desktop bounded scroll, horizontal overflow and sticky header rules", () => {
    const html = renderToStaticMarkup(
      <TableScrollFrame className="lg:max-h-[28rem]">
        <table>
          <thead>
            <tr>
              <th>When</th>
            </tr>
          </thead>
        </table>
      </TableScrollFrame>,
    );
    expect(html).toContain('data-slot="table-scroll-frame"');
    expect(html).toContain("lg:max-h-[28rem]");
    expect(html).toContain("lg:overflow-y-auto");
    expect(html).toContain("[&amp;_[data-slot=table-container]]:overflow-visible");
    expect(html).toContain("[&amp;_thead]:sticky");
    expect(html).toContain("<th>When</th>");
  });
});
