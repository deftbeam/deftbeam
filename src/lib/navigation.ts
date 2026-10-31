/**
 * A full page load instead of a client-side navigation. Use it when the user's context
 * changes (signing out, switching or leaving an organization): Next.js keeps visited pages
 * mounted but hidden for instant back-navigation, and those still hold the old context's data.
 * A full load drops them all.
 */
export function navigateWithFullReload(path: string) {
  window.location.assign(path);
}
