// Page numbers for long lists (?page=2 in the URL, so a page can be shared and reloaded). Plain
// functions, used by the queries (offset, limit) and the <Pagination> component; offset paging,
// the usual choice for lists a person reads. A list that can grow past a few thousand rows per
// organization should page by cursor instead (the last row's date and ID).

/** Rows per page, unless a list chooses its own. */
export const PAGE_SIZE = 25;

/** The page asked for in the URL: a whole number from 1, anything else is page 1. */
export function pageFrom(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 && page <= 1_000_000 ? page : 1;
}

/** How many pages `total` rows fill; at least 1, so an empty list is page 1 of 1. */
export function pageCount(total: number, size = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

/**
 * The rows to read for a page: past the last page it's the last page, so a stale link (rows
 * deleted since) still shows something.
 */
export function pageWindow(page: number, total: number, size = PAGE_SIZE) {
  const current = Math.min(page, pageCount(total, size));
  return {
    page: current,
    pages: pageCount(total, size),
    offset: (current - 1) * size,
    limit: size,
  };
}
