import type { ComponentType } from "react";

// What features add to the sign-in form (a Client Component, so these run in the browser).
// Server-side additions to other pages are in src/features/extensions.ts.

export type SignInExtension = {
  /** Another way to sign in, under the provider buttons. */
  Button?: ComponentType<{ onSignedIn: () => void; onError: (message: string) => void }>;
  /**
   * Where to go when password sign-in succeeded but needs another step, given Better Auth's
   * result and the page to return to afterwards; null when it doesn't.
   */
  nextStep?: (result: unknown, callbackUrl: string) => string | null;
  /** Marks for the "Continue with ..." buttons of providers the feature adds, by provider ID. */
  providerIcons?: Record<string, ComponentType<{ className?: string }>>;
};

export const signInExtensions: SignInExtension[] = [];
