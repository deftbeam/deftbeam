import type { Locale } from "@/i18n/routing";
import { entryComponents } from "@/lib/content/mdx";

import { importEntry } from "../entries";

/** An entry's text, compiled from its MDX file while the site is built. */
export async function EntryContent({ locale, slug }: { locale: Locale; slug: string }) {
  "use cache";
  const { default: Content } = await importEntry(locale, slug);
  return <Content components={entryComponents(locale)} />;
}
