import { z } from "zod";

import { validationKey } from "@/lib/forms";

export const organizationNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, validationKey("titleRequired"))
    .max(60, validationKey("organizationNameTooLong")),
});

export const inviteMemberSchema = z.object({
  email: z.email(validationKey("emailInvalid")),
  // A preset or one of the organization's own roles; Better Auth refuses any other.
  role: z.string(validationKey("roleRequired")).trim().min(1, validationKey("roleRequired")),
});
