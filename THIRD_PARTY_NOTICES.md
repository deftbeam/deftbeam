# Third-party notices

Kitewell's own code is licensed under the MIT license (see `LICENSE`). It is built on the
open-source software below, which keeps its own licenses. All of it permits commercial use.

## Source code included in this repository

**shadcn/ui** — the components in `src/components/ui/` and `src/hooks/use-mobile.ts` were
generated with the shadcn CLI and then edited. They're yours to modify, and this notice must stay
with them:

```
MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The initial project files came from `create-next-app` (Next.js, MIT), including `AGENTS.md`.

## Fonts and icons

- **Geist** and **Geist Mono** (Vercel), SIL Open Font License 1.1. Downloaded from Google Fonts
  at build time and served with the app, which the license allows. The fonts may not be sold on
  their own.
- **Lucide** icons, ISC License, bundled into the app.

## npm packages

Installed by `pnpm install`, not included in this repository. Direct dependencies and their
licenses (from each package's `package.json`):

| Package                                                           | License    |
| ----------------------------------------------------------------- | ---------- |
| next, react, react-dom, @next/env                                 | MIT        |
| better-auth, auth (CLI)                                           | MIT        |
| @base-ui/react, cn, tw-animate-css                                | MIT        |
| class-variance-authority                                          | Apache-2.0 |
| drizzle-orm                                                       | Apache-2.0 |
| drizzle-kit                                                       | MIT        |
| postgres                                                          | Unlicense  |
| pg-boss                                                           | MIT        |
| stripe, resend, react-email                                       | MIT        |
| nodemailer                                                        | MIT-0      |
| zod, next-themes, server-only                                     | MIT        |
| next-intl                                                         | MIT        |
| lucide-react                                                      | ISC        |
| tailwindcss, @tailwindcss/turbopack, @tailwindcss/typography      | MIT        |
| @next/mdx, @mdx-js/loader, @mdx-js/react, @types/mdx              | MIT        |
| shadcn (CLI)                                                      | MIT        |
| typescript, @playwright/test                                      | Apache-2.0 |
| vitest, @vitejs/plugin-react, jsdom                               | MIT        |
| @testing-library/react, @testing-library/dom                      | MIT        |
| eslint, eslint-config-next, prettier, prettier-plugin-tailwindcss | MIT        |
| tsx                                                               | MIT        |

Across all 240 production packages (including indirect ones), every license is permissive (MIT,
ISC, Apache-2.0, BSD, BlueOak-1.0.0, Unlicense, CC0, 0BSD, MIT-0) with two notes:

- **sharp** (installed by Next.js for image optimization) downloads prebuilt **libvips**
  binaries under **LGPL-3.0**. That's compatible with commercial use: the binaries are fetched
  from npm, not shipped in this repository, and stay replaceable.
- **caniuse-lite** (browser-support data used at build time) is **CC-BY-4.0**.

To re-check after changing dependencies: `pnpm licenses list --prod`.
