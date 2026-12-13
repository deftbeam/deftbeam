# Changelog

The marketing site has a changelog at `/changelog`, in every language: what changed in the
product, for your customers. Entries are MDX files in the repository, like blog posts
([blog.md](blog.md)), so writing one is the same: your editor, a pull request, a deploy.

Unlike the blog, the changelog is one page: every entry in full, newest first, because
customers scan it rather than read it post by post.

## Writing an entry

Add a file `src/content/changelog/<language>/<date>-<words>.mdx`, for example
`src/content/changelog/en/2026-11-20-dark-mode.mdx`. The date (YYYY-MM-DD) is the entry's
date; the words after it are lowercase, joined by hyphens, and make its anchor
(`/changelog#2026-11-20-dark-mode`). Start the file with its details:

```js
export const entry = {
  title: "Dark mode",
  tag: "new", // optional: "new", "improved" or "fixed", shown next to the date
  draft: true, // optional: only `pnpm dev` shows drafts
};
```

Then write Markdown, as in a blog post: lists, links, code, images from `public/`. Links to the
site's own pages (`/settings/billing`) keep the reader's language. Keep `##` headings out: each
entry's title is already a heading on the page.

An entry's details are checked when the site builds: a missing title, an unknown tag or a file
name that doesn't start with a real date stops the build with the file's name.

`src/content/changelog/` comes with an example, `2026-11-11-changelog.mdx` (in English and
Chinese), and the English draft `2026-11-10-draft-example.mdx`; delete them when you write your
own, along with `e2e/changelog.spec.ts`'s checks of them. Keep at least one `.mdx` file in the
folder, though: with none, `pnpm build` fails with
`Can't resolve '@/content/changelog/' <dynamic>`. Until your first entry, keep the draft
(production leaves it out), or remove the changelog ("Removing the changelog" below).

## Languages and drafts

As in the blog: an entry exists in the languages it's written in, and the same file name in
another language's folder is its translation. `/changelog` in a language shows that language's
entries only. `draft: true` shows the entry in `pnpm dev`, marked as a draft, and leaves it out
of production builds and the feed.

## Where customers find it

- **The footer** of every marketing page links to it (`footerLinks` in
  `src/features/site-extensions.ts`).
- **"What's new"** at the bottom of the app's sidebar, for signed-in customers
  (`sidebarFooterItems` in `src/features/shell/sidebar-extensions.ts`). It has no unread badge:
  that would need to remember what each person has seen.
- **`/changelog/feed`, `/zh/changelog/feed`:** an RSS feed per language, linked from the page.
  Each item links to its entry's anchor.
- **`sitemap.xml`:** `/changelog` in every language, dated by the newest entry.

The page is prerendered when the site is built (entries are read inside `"use cache"` functions
in `src/features/changelog/entries.ts`). Publishing an entry is a deploy.

## How it's built

The blog and the changelog share their reader in `src/lib/content/`: listing a language's files,
checking an entry's details, drafts and ordering (`entries.ts`, `files.ts`), the MDX elements
that keep links in the reader's language (`mdx.tsx`) and the RSS feed (`feed.ts`). A third
collection (case studies, a glossary) would use the same pieces. Entries render with the blog's
styles (the `prose` class in `src/app/globals.css`).

## Removing the changelog

Delete `src/content/changelog`, `src/features/changelog`,
`src/app/[locale]/(marketing)/changelog`, `src/i18n/messages/*/changelog.json`,
`e2e/changelog.spec.ts` and this page; take `changelog` out of `MESSAGE_AREAS` and `AppMessages`
in `src/i18n/messages.ts`, `changelogLink` and `changelogSitemap` out of
`src/features/site-extensions.ts`, and `WhatsNewLink` out of `src/features/shell/sidebar-extensions.ts`.
Keep `src/lib/content/` and the MDX setup while the blog uses them ([blog.md](blog.md), "Removing
the blog").
