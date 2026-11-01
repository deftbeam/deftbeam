import type { Locale } from "@/i18n/routing";
import type { Translator } from "@/i18n/translator";

/**
 * A new sandbox, as features see it when they add their sample data (`demoSeeders` in
 * src/features/extensions.ts). Write in the sandbox's language with `t`.
 */
export type DemoSandbox = {
  organizationId: string;
  /** The visitor's account, owner of the organization. */
  ownerId: string;
  /** Sample teammates already in the organization. */
  teammates: { id: string; name: string }[];
  locale: Locale;
  t: Translator;
  now: Date;
};
