"use server";

import { getTranslations } from "next-intl/server";

import { resetPasswordSchema } from "@/features/auth/schemas";
import { requireUser, setFirstPassword } from "@/lib/auth/session";
import { validate, type FieldErrors } from "@/lib/forms";

export type SetPasswordState =
  | { status: "idle" }
  | { status: "success" }
  | { status: "error"; message?: string; fieldErrors?: FieldErrors };

/**
 * Adds a first password for someone who signs in with magic links or a sign-in provider, so they
 * can also sign in with their email and a password (and, in modules that need one, turn on
 * two-factor sign-in). Someone who has a password changes it with the form that asks for it.
 */
export async function setPassword(
  _previous: SetPasswordState,
  formData: FormData,
): Promise<SetPasswordState> {
  await requireUser();
  const { data, errors } = validate(resetPasswordSchema, formData);
  if (errors) return { status: "error", fieldErrors: errors };

  const result = await setFirstPassword(data.password);
  if (result === "set") return { status: "success" };
  const t = await getTranslations("account");
  return {
    status: "error",
    message: result === "signInAgain" ? t("setPasswordSignInAgain") : t("setPasswordAlreadySet"),
  };
}
