/**
 * A full page load instead of a client-side navigation. Use it when the user's context
 * changes (signing out, switching or leaving an organization): Next.js keeps visited pages
 * mounted but hidden for instant back-navigation, and those still hold the old context's data.
 * A full load drops them all.
 *
 * `replace` takes the current page out of the browser's history, for a page that only leads
 * onward: Back would open it again, and it would lead onward again.
 */
export function navigateWithFullReload(path: string, { replace = false } = {}) {
  if (replace) window.location.replace(path);
  else window.location.assign(path);
}
