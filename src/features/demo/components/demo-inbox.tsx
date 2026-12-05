import { MailIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

import { openInvitationAs } from "../actions";
import { inboxEmail, listInbox } from "../inbox";
import { sandboxOf } from "../sandbox";
import { SwitchAccountButton } from "./switch-account-button";

/**
 * The sandbox's inbox: what the app would have emailed, kept instead of sent. An invitation can
 * be opened as the person it was sent to, which completes the invitation flow inside the demo.
 */
export async function DemoInbox({ selectedId }: { selectedId: string | undefined }) {
  if (!env.DEMO_MODE) notFound();
  const { user, organization } = await requireOrg();
  const sandbox = await sandboxOf(user.id);
  if (!sandbox || sandbox.organizationId !== organization.id) notFound();

  const [t, format, emails] = await Promise.all([
    getTranslations("demo.inbox"),
    getFormatter(),
    listInbox(organization.id),
  ]);
  const selected = selectedId ?? emails[0]?.id;
  const email = selected ? await inboxEmail(organization.id, selected) : null;

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <Link href="/demo/emails" className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("templates")}
        </Link>
      </div>

      {emails.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("emptyTitle")}</CardTitle>
            <CardDescription>{t("empty")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/settings/members" className={buttonVariants()}>
              {t("emptyAction")}
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <ul aria-label={t("listLabel")} className="grid content-start gap-1">
            {emails.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/inbox?email=${item.id}`}
                  aria-current={item.id === selected ? "true" : undefined}
                  className={cn(
                    "grid gap-0.5 rounded-md border px-3 py-2 text-sm hover:bg-muted",
                    item.id === selected && "border-primary bg-muted",
                  )}
                >
                  <span className="truncate font-medium">{item.subject}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {t("to", { address: item.to })} ·{" "}
                    {format.dateTime(item.createdAt, { timeStyle: "short" })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {email && (
            <section aria-label={email.subject} className="grid content-start gap-4">
              <div className="grid gap-1">
                <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
                  <MailIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {email.subject}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("to", { address: email.to })} ·{" "}
                  {format.dateTime(email.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
              {email.pendingInvitation && (
                <div className="grid gap-2 rounded-lg border bg-muted/50 p-4 text-sm">
                  <p>{t("invitationHint", { address: email.pendingInvitation.email })}</p>
                  <SwitchAccountButton
                    action={openInvitationAs.bind(null, email.id)}
                    label={t("openAs", { address: email.pendingInvitation.email })}
                  />
                </div>
              )}
              {/* The email exactly as rendered, isolated from the page: no scripts, and its links
                  open in the whole window. A link opened in a new tab (Ctrl-click, middle click)
                  leaves the sandbox; otherwise the tab inherits it and the app's page loads with
                  no scripts or styles. */}
              <iframe
                title={email.subject}
                srcDoc={`<base target="_top">${email.html}`}
                sandbox="allow-top-navigation-by-user-activation allow-popups allow-popups-to-escape-sandbox"
                className="h-[640px] w-full rounded-lg border"
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
