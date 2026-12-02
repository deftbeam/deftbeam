/** Escapes `%`, `_` and `\` so user input matches literally in SQL `LIKE` / `ILIKE` filters. */
export function escapeLike(term: string) {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Wraps a search term as `%term%` for SQL `ILIKE`, with wildcards in the term escaped. */
export function contains(term: string) {
  return `%${escapeLike(term)}%`;
}
