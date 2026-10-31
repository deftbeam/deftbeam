import { z } from "zod";

// Client-side checks for instant feedback. Better Auth validates again on the server; keep
// the password length here in sync with `minPasswordLength` in src/lib/auth/server.ts.
// Messages are keys in the "validation" messages, translated where they're shown (TextField).
export const MIN_PASSWORD_LENGTH = 8;

const email = z.email("emailInvalid");
const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, "passwordTooShort")
  .max(128, "passwordTooLong");

export const signInSchema = z.object({ email, password: z.string().min(1, "passwordRequired") });
export const magicLinkSchema = z.object({ email });
export const signUpSchema = z.object({
  name: z.string().trim().min(1, "nameRequired").max(100, "nameTooLong"),
  email,
  password,
});
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "passwordsDontMatch",
  });
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "currentPasswordRequired"),
    password,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "passwordsDontMatch",
  });
export const profileSchema = z.object({
  name: z.string().trim().min(1, "nameRequired").max(100, "nameTooLong"),
});
