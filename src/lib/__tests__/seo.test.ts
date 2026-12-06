import { describe, expect, it } from "vitest";

import { site } from "@/config/site";

import { pageMetadata, SHARE_IMAGE } from "../seo";

describe("pageMetadata", () => {
  const pricing = (locale: "en" | "zh") =>
    pageMetadata({ path: "/pricing", locale, title: "Pricing", description: "Plans and prices." });

  it("points the canonical at the page in its own language", () => {
    expect(pricing("en").alternates?.canonical).toBe("/pricing");
    expect(pricing("zh").alternates?.canonical).toBe("/zh/pricing");
  });

  it("lists every language and a default for the rest", () => {
    expect(pricing("zh").alternates?.languages).toEqual({
      en: "/pricing",
      "zh-CN": "/zh/pricing",
      "x-default": "/pricing",
    });
  });

  it("shares the page's own title and description, not the site's", () => {
    const { openGraph, twitter } = pricing("zh");
    expect(openGraph).toMatchObject({
      title: `Pricing | ${site.name}`,
      description: "Plans and prices.",
      url: "/zh/pricing",
      locale: "zh_CN",
      images: [SHARE_IMAGE],
    });
    expect(twitter).toMatchObject({
      title: `Pricing | ${site.name}`,
      description: "Plans and prices.",
    });
  });

  it("takes an absolute title as it is", () => {
    const home = pageMetadata({
      path: "/",
      locale: "en",
      title: { absolute: site.name },
      description: "A product.",
    });
    expect(home.openGraph?.title).toBe(site.name);
    expect(home.alternates?.canonical).toBe("/");
  });

  it("keeps a page out of search results when asked", () => {
    expect(pricing("en").robots).toBeUndefined();
    const hidden = pageMetadata({
      path: "/terms",
      locale: "en",
      title: "Terms",
      description: "Terms.",
      index: false,
    });
    expect(hidden.robots).toEqual({ index: false, follow: true });
  });

  it("lists only the languages a page exists in", () => {
    const post = pageMetadata({
      path: "/blog/hello",
      locale: "zh",
      title: "Hello",
      description: "A post.",
      locales: ["zh"],
    });
    expect(post.alternates?.languages).toEqual({ "zh-CN": "/zh/blog/hello" });
  });
});
