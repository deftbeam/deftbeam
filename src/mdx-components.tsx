import type { MDXComponents } from "mdx/types";

// Components every MDX file renders its elements with; @next/mdx requires this file. Blog posts
// add their own in src/features/blog/components/post-content.tsx, and get their styles from the
// `prose` class around them (globals.css).
const components: MDXComponents = {};

export function useMDXComponents(): MDXComponents {
  return components;
}
