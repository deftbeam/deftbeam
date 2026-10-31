import { z } from "zod";

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "titleRequired").max(80, "projectNameTooLong"),
  description: z
    .string()
    .trim()
    .max(500, "descriptionTooLong")
    .optional()
    .transform((value) => value || null),
});
