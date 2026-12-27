import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** True while rendering on the server or hydrating its HTML; false once React renders on its own. */
export function useIsHydrating() {
  return useSyncExternalStore(
    noSubscription,
    () => false,
    () => true,
  );
}
