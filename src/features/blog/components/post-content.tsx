import type { MDXComponents } from "mdx/types";

import { localizedPath } from "@/i18n/paths";
import type { Locale } from "@/i18n/routing";

import { importPost } from "../posts";

/** A post's text, compiled from its MDX file while the site is built. */
export async function PostContent({ locale, slug }: { locale: Locale; slug: string }) {
  "use cache";
  const { default: Content } = await importPost(locale, slug);
  // Links within the site keep the post's language prefix (/zh/...). Built here from `locale`:
  // the i18n Link reads the request, which a cached component can't.
  const components: MDXComponents = {
    a: ({ href = "", ...props }) => (
      <a href={href.startsWith("/") ? localizedPath(href, locale) : href} {...props} />
    ),
  };
  return <Content components={components} />;
}
