# Blog

The marketing site has a blog at `/blog`, in every language. Posts are MDX files in the
repository (Markdown that can also hold React components), so they're written in your editor,
reviewed in pull requests and released with the code. No CMS and no account.

## Writing a post

Add a file `src/content/blog/<language>/<address>.mdx`, for example
`src/content/blog/en/launch-week.mdx` for `/blog/launch-week`. The address is lowercase words
joined by hyphens. Start the file with its details:

```js
export const post = {
  title: "Launch week",
  description: "One or two sentences, shown in the list and in search results.",
  date: "2026-11-10", // YYYY-MM-DD
  author: "Ada Lovelace",
  image: "/blog/launch-week.png", // optional: a 1200 × 630 share image in public/
  draft: true, // optional: only `pnpm dev` shows drafts
};
```

Then write Markdown: `##` headings (the title is already the page's main heading), lists,
links, code blocks, quotes and images from `public/` (`![What it shows](/blog/picture.png)`).
It's CommonMark: tables and other GitHub extensions aren't on (see "Changing how posts render").

A post's details are checked when the site builds: a missing title or a malformed date stops the
build with the file's name.

`src/content/blog/` comes with two examples, `writing-posts.mdx` (in English and Chinese) and
the English draft `draft-example.mdx`; delete them when you write your own, along with
`e2e/blog.spec.ts`'s checks of them. Keep at least one `.mdx` file in the folder, though: with
none, `pnpm build` fails with `Can't resolve '@/content/blog/' <dynamic>`. Until your first
post, keep the draft (production leaves it out entirely), or remove the blog ("Removing the blog"
below).

## Languages

A post exists in the languages it's written in. The same file name in another language's folder
is its translation: the two link to each other ("Read in ..."), and search engines are told
about both. `/blog` in a language lists only that language's posts. A reader who switches
language on a post that isn't translated gets a page saying which languages it's in, with links
to them, instead of a 404 (that page isn't indexed).

## Drafts

`draft: true` shows the post in `pnpm dev`, marked as a draft, and leaves it out of production
builds entirely: not in the list, the feed or the sitemap, and its address is a 404. Remove the
line to publish.

## What readers and search engines get

- `/blog`: the language's posts, newest first, with date, author and reading time.
- `/blog/<address>`: the post, styled by `@tailwindcss/typography` (the `prose` class) in the
  design tokens (`src/app/globals.css`), light and dark, with `BlogPosting` structured data and
  its share image when it has one (the site's otherwise).
- `/blog/feed`, `/zh/blog/feed`: an RSS feed per language, linked from `/blog`.
- `sitemap.xml`: `/blog` and every published post, in the languages it exists in.

Every blog page is prerendered when the site is built (the posts are read inside `"use cache"`
functions in `src/features/blog/posts.ts`). Publishing a post is a deploy.

## Changing how posts render

- Elements: `src/mdx-components.tsx` (every MDX file) and `entryComponents()` in
  `src/lib/content/mdx.tsx` (posts and changelog entries, such as links keeping the language
  prefix).
- Styles: the `.prose` variables in `src/app/globals.css`.
- Markdown extensions: remark and rehype plugins go in `createMDX()` in `next.config.ts`, named
  as strings so Turbopack can load them (Next.js's MDX guide). Check a plugin against the
  dependency rules in `docs/dependencies.md` first.

## Removing the blog

Delete `src/content/blog`, `src/features/blog`, `src/app/[locale]/(marketing)/blog`,
`src/i18n/messages/*/blog.json`, `e2e/blog.spec.ts` and this page; take `blog` out of
`MESSAGE_AREAS` and `AppMessages` in `src/i18n/messages.ts` and `blogLink` and `blogSitemap` out
of `src/features/site-extensions.ts`. Keep `src/lib/content/` and the MDX setup (`next.config.ts`,
`src/mdx-components.tsx`): the changelog ([changelog.md](changelog.md)) uses them too. Without
the changelog as well, they can go with the `@next/mdx`, `@mdx-js/*`, `@types/mdx` and
`@tailwindcss/typography` packages.
