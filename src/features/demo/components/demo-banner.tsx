import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { site } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { hoursLeft } from "../limits";
import { sandboxOf } from "../sandbox";

// On every signed-in page of a sandbox: what this is, how long it lasts, and the deployment's
// call to action (DEMO_CTA, DEMO_CTA_URL).
export async function DemoBanner() {
  if (!env.DEMO_MODE) return null;
  const session = await getSession();
  if (!session) return null;
  const sandbox = await sandboxOf(session.user.id);
  if (!sandbox) return null;
  const t = await getTranslations("demo.banner");

  return (
    <div
      role="region"
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-primary px-4 py-2 text-center text-sm text-primary-foreground"
    >
      <p>{t("text", { product: site.name, hours: hoursLeft(sandbox.expiresAt, new Date()) })}</p>
      <div className="flex items-center gap-3">
        <Link href="/demo/emails" className="underline underline-offset-4">
          {t("emails")}
        </Link>
        <a href={env.DEMO_CTA_URL} className={buttonVariants({ size: "sm", variant: "secondary" })}>
          {t(env.DEMO_CTA)}
        </a>
      </div>
    </div>
  );
}
