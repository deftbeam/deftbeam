import { useLayoutEffect, useRef } from "react";

/**
 * Runs `reset` when the page is left after a submission. Next.js keeps a visited page mounted but
 * hidden (React's `<Activity>`), so without this a form's result outlives the visit: someone who
 * signed up, went back and opened the sign-up page again found "Check your email" for the last
 * address instead of the form. A layout effect's cleanup runs as the page is hidden, before it
 * can show again.
 *
 * Call the returned function when a submission sets a result. Only then does leaving reset it,
 * so a draft the person left mid-way is kept, and React's development double mount (which runs
 * the cleanup once) doesn't wipe a message the page started with.
 */
export function useResetWhenHidden(reset: () => void): () => void {
  const latest = useRef(reset);
  const armed = useRef(false);
  useLayoutEffect(() => {
    latest.current = reset;
  });
  useLayoutEffect(
    () => () => {
      if (!armed.current) return;
      armed.current = false;
      latest.current();
    },
    [],
  );
  return () => {
    armed.current = true;
  };
}
