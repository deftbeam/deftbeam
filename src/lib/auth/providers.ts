import "server-only";

import { io } from "next/cache";

import { env } from "@/lib/env";

import { authExtensions } from "./extensions";

/** What the sign-in and sign-up pages need to show a provider's button. */
export type SocialButton = { id: string; label: string };

export type SocialProvider = SocialButton & {
  clientId: string | undefined;
  clientSecret: string | undefined;
  /** Provider-specific Better Auth options. */
  options?: Record<string, string>;
  /** Registered by a plugin (generic OAuth) instead of Better Auth's built-in providers. */
  viaPlugin?: boolean;
};

// Every sign-in provider the app supports: these, then the ones auth modules add (./extensions.ts).
// A provider is enabled when its credentials are set in the environment, and the sign-in page
// shows a button only for enabled ones. To add another provider Better Auth has built in, add an
// entry here, its variables to env-schema.ts and .env.example, and its callback URL to
// docs/auth.md.
function providers(): SocialProvider[] {
  return [
    {
      id: "google",
      label: "Google",
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
    {
      id: "github",
      label: "GitHub",
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    },
    ...authExtensions.flatMap((extension) => extension.socialProviders?.() ?? []),
  ];
}

function enabled(): (SocialProvider & { clientId: string; clientSecret: string })[] {
  // A public demo signs visitors into sandboxes, never into accounts of their own.
  if (env.DEMO_MODE) return [];
  return providers().filter(
    (provider): provider is SocialProvider & { clientId: string; clientSecret: string } =>
      Boolean(provider.clientId && provider.clientSecret),
  );
}

/**
 * The buttons to show, in the order above. Call it inside `<Suspense>`: it waits for the request,
 * because a prerendered page would otherwise show the buttons of the build's environment rather
 * than the running server's.
 */
export async function socialButtons(): Promise<SocialButton[]> {
  await io();
  return enabled().map(({ id, label }) => ({ id, label }));
}

/** Better Auth's `socialProviders` setting: the enabled providers it has built in. */
export function builtInSocialProviders() {
  return Object.fromEntries(
    enabled()
      .filter((provider) => !provider.viaPlugin)
      .map(({ id, clientId, clientSecret, options }) => [
        id,
        { clientId, clientSecret, ...options },
      ]),
  );
}
