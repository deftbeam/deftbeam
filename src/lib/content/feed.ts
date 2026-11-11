import { dayOf } from "./entries";

// An RSS 2.0 feed of a collection's entries (/blog/feed, /changelog/feed). Their routes have no
// ".xml" ending: the proxy, which adds the language, skips addresses that look like files.

export type FeedItem = {
  title: string;
  /** Absolute. */
  link: string;
  description?: string;
  author?: string;
  /** YYYY-MM-DD. */
  date: string;
  category?: string;
};

export type Feed = {
  title: string;
  /** Absolute: the page the feed is for. */
  link: string;
  description: string;
  /** A BCP 47 language tag, such as en or zh-CN. */
  language: string;
  items: FeedItem[];
};

const escape = (text: string) => text.replace(/[<>&'"]/g, (char) => `&#${char.charCodeAt(0)};`);

export function rssFeed(feed: Feed): Response {
  const optional = (tag: string, value: string | undefined) =>
    value === undefined ? [] : [`      <${tag}>${escape(value)}</${tag}>`];
  const items = feed.items.map((item) =>
    [
      "    <item>",
      `      <title>${escape(item.title)}</title>`,
      `      <link>${escape(item.link)}</link>`,
      `      <guid isPermaLink="true">${escape(item.link)}</guid>`,
      ...optional("description", item.description),
      ...optional("dc:creator", item.author),
      ...optional("category", item.category),
      `      <pubDate>${dayOf(item.date).toUTCString()}</pubDate>`,
      "    </item>",
    ].join("\n"),
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escape(feed.title)}</title>
    <link>${escape(feed.link)}</link>
    <description>${escape(feed.description)}</description>
    <language>${feed.language}</language>
${items.join("\n")}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
