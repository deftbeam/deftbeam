import { describe, expect, it } from "vitest";

import { pageCount, pageFrom, pageNumbers, pageWindow } from "../paging";

describe("paging", () => {
  it("reads the page from the URL, page 1 for anything else", () => {
    expect(pageFrom("3")).toBe(3);
    expect(pageFrom(["2", "5"])).toBe(2);
    for (const bad of [undefined, "", "0", "-1", "1.5", "abc", "1e9"])
      expect(pageFrom(bad)).toBe(1);
  });

  it("counts pages, with an empty list on page 1 of 1", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(26)).toBe(2);
    expect(pageCount(10, 3)).toBe(4);
  });

  it("gives each page its rows, and the last page for one past the end", () => {
    expect(pageWindow(1, 60)).toEqual({ page: 1, pages: 3, offset: 0, limit: 25 });
    expect(pageWindow(3, 60)).toEqual({ page: 3, pages: 3, offset: 50, limit: 25 });
    expect(pageWindow(9, 60)).toEqual({ page: 3, pages: 3, offset: 50, limit: 25 });
    expect(pageWindow(2, 0)).toEqual({ page: 1, pages: 1, offset: 0, limit: 25 });
  });

  it("builds a compact page number sequence with ellipses for long lists", () => {
    expect(pageNumbers(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageNumbers(1, 10)).toEqual([1, 2, "ellipsis", 10]);
    expect(pageNumbers(5, 10)).toEqual([1, "ellipsis", 4, 5, 6, "ellipsis", 10]);
    expect(pageNumbers(10, 10)).toEqual([1, "ellipsis", 9, 10]);
  });
});
