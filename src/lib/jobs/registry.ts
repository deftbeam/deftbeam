import { cleanupJob } from "./cleanup";
import type { JobDefinition } from "./define";
import { emailJob } from "./email";

/**
 * Every kind of background job. To add one, define it with `defineJob()` (see cleanup.ts) and
 * list it here; queue it from app code with `enqueue()` from `@/lib/jobs/server`.
 */
export const jobs: JobDefinition<never>[] = [emailJob, cleanupJob];
