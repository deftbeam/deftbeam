import { describe, expect, it } from "vitest";

import { validate } from "@/lib/forms";

import { resetPasswordSchema, signUpSchema } from "../schemas";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("validate", () => {
  it("returns parsed values when the form is valid", () => {
    const result = validate(
      signUpSchema,
      form({ name: "  Ada  ", email: "ada@example.com", password: "correct horse" }),
    );
    expect(result).toEqual({
      data: { name: "Ada", email: "ada@example.com", password: "correct horse" },
    });
  });

  // Messages are keys in the "validation" messages; forms show them in the page's language.
  it("returns the first message for each invalid field", () => {
    const result = validate(signUpSchema, form({ name: "", email: "nope", password: "short" }));
    expect(result.errors).toEqual({
      name: "nameRequired",
      email: "emailInvalid",
      password: "passwordTooShort",
    });
  });

  it("reports mismatched passwords on the confirmation field", () => {
    const result = validate(
      resetPasswordSchema,
      form({ password: "long enough", confirmPassword: "different!" }),
    );
    expect(result.errors).toEqual({ confirmPassword: "passwordsDontMatch" });
  });
});
