import { useTranslations } from "next-intl";

type AuthError = { code?: string; message?: string; status?: number };

/**
 * Text for an error from the auth client (Better Auth). Its codes users can run into have
 * translations under "authErrors"; anything else shows the server's message, or the fallback.
 * The app's own errors raised in Better Auth hooks arrive already translated (src/lib/auth/server.ts).
 */
export function useAuthErrorText() {
  const t = useTranslations("authErrors");
  return (error: AuthError, fallback: string): string => {
    // The code comes from the server at run time; `t.has()` is what checks it's one of the keys.
    const key = error.code as Parameters<typeof t>[0] | undefined;
    if (key && t.has(key)) return t(key);
    if (error.status === 429) return t("TOO_MANY_REQUESTS");
    return error.message || fallback;
  };
}
