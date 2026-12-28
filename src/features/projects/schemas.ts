import { z } from "zod";

import { validationKey } from "@/lib/forms";

export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, validationKey("titleRequired"))
    .max(80, validationKey("projectNameTooLong")),
  description: z
    .string()
    .trim()
    .max(500, validationKey("descriptionTooLong"))
    .optional()
    .transform((value) => value || null),
});
