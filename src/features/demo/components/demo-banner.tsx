import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { site } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { topRole } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { viewAs } from "../actions";
import { hoursLeft } from "../limits";
import { sandboxMembers, sandboxOf } from "../sandbox";
import { SwitchAccountButton } from "./switch-account-button";
import { ViewAsMenu } from "./view-as-menu";

// On every signed-in page of a sandbox: what this is, how long it lasts, its inbox, viewing the
// app as a teammate, and the deployment's call to action (DEMO_CTA, DEMO_CTA_URL). As someone
// other than the owner, it says who the visitor is and takes them back.
export async function DemoBanner() {
  if (!env.DEMO_MODE) return null;
  const session = await getSession();
  if (!session) return null;
  const sandbox = await sandboxOf(session.user.id);
  if (!sandbox) return null;
  const [t, tAll, members] = await Promise.all([
    getTranslations("demo.banner"),
    getTranslations(),
    sandboxMembers(sandbox),
  ]);

  const roleOf = (role: string) => tAll(`roles.${topRole(role)}`);
  const me = members.find((person) => person.id === session.user.id);
  const owner = members.find((person) => person.id === sandbox.ownerId);
  const isOwner = session.user.id === sandbox.ownerId;
  const others = members
    .filter((person) => person.id !== session.user.id && person.id !== sandbox.ownerId)
    .map((person) => ({ id: person.id, name: person.name, role: roleOf(person.role) }));

  return (
    <div
      role="region"
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-primary px-4 py-2 text-center text-sm text-primary-foreground"
    >
      <p>
        {isOwner
          ? t("text", { product: site.name, hours: hoursLeft(sandbox.expiresAt, new Date()) })
          : me
            ? t("viewingAsRole", { name: session.user.name, role: roleOf(me.role) })
            : t("viewingAs", { name: session.user.name })}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* The inbox needs the organization, which an invitee who hasn't accepted isn't in. */}
        {me && (
          <Link href="/inbox" className="underline underline-offset-4">
            {t("inbox")}
          </Link>
        )}
        {!isOwner && owner && (
          <SwitchAccountButton
            action={viewAs.bind(null, owner.id)}
            label={t("backTo", { name: owner.name })}
            variant="secondary"
            size="sm"
          />
        )}
        {others.length > 0 && <ViewAsMenu people={others} />}
        {isOwner && (
          <a
            href={env.DEMO_CTA_URL}
            className={buttonVariants({ size: "sm", variant: "secondary" })}
          >
            {t(env.DEMO_CTA)}
          </a>
        )}
      </div>
    </div>
  );
}
