import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { site } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { env } from "@/lib/env";

import { switchToOwner } from "../actions";
import { hoursLeft } from "../limits";
import { sandboxOf } from "../sandbox";
import { SwitchAccountButton } from "./switch-account-button";

// On every signed-in page of a sandbox: what this is, how long it lasts, its inbox, and the
// deployment's call to action (DEMO_CTA, DEMO_CTA_URL). After opening an invitation as someone,
// it says who the visitor is now and takes them back to the owner.
export async function DemoBanner() {
  if (!env.DEMO_MODE) return null;
  const session = await getSession();
  if (!session) return null;
  const sandbox = await sandboxOf(session.user.id);
  if (!sandbox) return null;
  const t = await getTranslations("demo.banner");
  const [owner] =
    sandbox.ownerId && sandbox.ownerId !== session.user.id
      ? await db.select({ name: user.name }).from(user).where(eq(user.id, sandbox.ownerId))
      : [];

  return (
    <div
      role="region"
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-primary px-4 py-2 text-center text-sm text-primary-foreground"
    >
      <p>
        {owner
          ? t("viewingAs", { name: session.user.name })
          : t("text", { product: site.name, hours: hoursLeft(sandbox.expiresAt, new Date()) })}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {owner ? (
          <SwitchAccountButton
            action={switchToOwner}
            label={t("backTo", { name: owner.name })}
            variant="secondary"
            size="sm"
          />
        ) : (
          <>
            <Link href="/inbox" className="underline underline-offset-4">
              {t("inbox")}
            </Link>
            <a
              href={env.DEMO_CTA_URL}
              className={buttonVariants({ size: "sm", variant: "secondary" })}
            >
              {t(env.DEMO_CTA)}
            </a>
          </>
        )}
      </div>
    </div>
  );
}
