/**
 * The legal pages still showing the kit's template text. Each one shows a "placeholder" notice,
 * stays out of search results and is left out of the sitemap. Remove a page from this list once
 * its reviewed text (in every language, under marketing.legal) has replaced the template.
 */
export const PLACEHOLDER_LEGAL_PAGES: readonly string[] = ["/terms", "/privacy"];

export function isPlaceholderLegalPage(path: string): boolean {
  return PLACEHOLDER_LEGAL_PAGES.includes(path);
}
