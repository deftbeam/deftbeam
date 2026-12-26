import { useSyncExternalStore } from "react";

/** A hook that's true on screens narrower than `width` pixels, and false during server rendering. */
function narrowerThan(width: number) {
  const query = `(max-width: ${width - 1}px)`;
  const subscribe = (onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  };
  return function useNarrower() {
    return useSyncExternalStore(
      subscribe,
      () => window.matchMedia(query).matches,
      () => false,
    );
  };
}

/** Phones: narrower than Tailwind's `md`. */
export const useIsMobile = narrowerThan(768);

/** Phones and tablets held upright: narrower than Tailwind's `lg`, where the sidebar is a drawer. */
export const useIsCompact = narrowerThan(1024);
