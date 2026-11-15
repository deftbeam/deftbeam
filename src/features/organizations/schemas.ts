import { z } from "zod";

export const organizationNameSchema = z.object({
  name: z.string().trim().min(1, "titleRequired").max(60, "organizationNameTooLong"),
});

export const inviteMemberSchema = z.object({
  email: z.email("emailInvalid"),
  // A preset or one of the organization's own roles; Better Auth refuses any other.
  role: z.string("roleRequired").trim().min(1, "roleRequired"),
});
