import { useTranslations } from "next-intl";

type AuthError = { code?: string; message?: string; status?: number };

/**
 * Text for an error from the auth client (Better Auth). Its codes users can run into have
 * translations under "authErrors"; any other code shows the fallback, since Better Auth's message
 * is technical and only in English. The app's own errors raised in Better Auth hooks have no code
 * and arrive already translated (`translatedError()` in src/lib/auth/extension.ts).
 */
export function useAuthErrorText() {
  const t = useTranslations("authErrors");
  return (error: AuthError, fallback: string): string => {
    // The code comes from the server at run time; `t.has()` is what checks it's one of the keys.
    const key = error.code as Parameters<typeof t>[0] | undefined;
    if (key && t.has(key)) return t(key);
    if (error.status === 429) return t("TOO_MANY_REQUESTS");
    return (!error.code && error.message) || fallback;
  };
}

/**
 * Text for a sign-in that ended away from the form: an email link or a provider sent the person
 * back to /sign-in with `?error=<code>`. The code comes from the address, so it only picks one of
 * these messages and is never shown.
 */
export function useSignInFailureText() {
  const t = useTranslations("auth.signIn");
  return (code: string): string => {
    if (code === "INVALID_TOKEN" || code === "TOKEN_EXPIRED") return t("linkExpired");
    if (code === "account_not_linked") return t("accountNotLinked");
    return t("notFinished");
  };
}
