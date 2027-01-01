import { z } from "zod";

import { validationKey } from "@/lib/forms";

import { MIN_PASSWORD_LENGTH } from "./password-length";

// Client-side checks for instant feedback. Better Auth validates again on the server.
// Messages are keys in the "validation" messages, translated where they're shown (TextField).
const email = z.email(validationKey("emailInvalid"));
const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, validationKey("passwordTooShort"))
  .max(128, validationKey("passwordTooLong"));

export const signInSchema = z.object({
  email,
  password: z.string().min(1, validationKey("passwordRequired")),
});
export const magicLinkSchema = z.object({ email });
export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, validationKey("nameRequired"))
    .max(100, validationKey("nameTooLong")),
  email,
  password,
});
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: validationKey("passwordsDontMatch"),
  });
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, validationKey("currentPasswordRequired")),
    password,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: validationKey("passwordsDontMatch"),
  });
export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, validationKey("nameRequired"))
    .max(100, validationKey("nameTooLong")),
});
