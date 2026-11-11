import type { Locale } from "@/i18n/routing";
import { entryComponents } from "@/lib/content/mdx";

import { importPost } from "../posts";

/** A post's text, compiled from its MDX file while the site is built. */
export async function PostContent({ locale, slug }: { locale: Locale; slug: string }) {
  "use cache";
  const { default: Content } = await importPost(locale, slug);
  return <Content components={entryComponents(locale)} />;
}
