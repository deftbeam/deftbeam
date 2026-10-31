import { z } from "zod";

import { ROLES } from "@/lib/auth/roles";

export const organizationNameSchema = z.object({
  name: z.string().trim().min(1, "titleRequired").max(60, "organizationNameTooLong"),
});

export const inviteMemberSchema = z.object({
  email: z.email("emailInvalid"),
  role: z.enum(ROLES, "roleRequired"),
});
