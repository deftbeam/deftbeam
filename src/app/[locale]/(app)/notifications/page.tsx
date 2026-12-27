import { BellIcon, SettingsIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { z } from "zod";

import { EmptyState } from "@/components/empty-state";
import { FilterPills } from "@/components/filter-pills";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { Pagination } from "@/components/pagination";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { MarkAllReadButton } from "@/features/notifications/components/mark-all-read-button";
import { NotificationLink } from "@/features/notifications/components/notification-link";
import { countNotifications, listNotifications } from "@/features/notifications/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { currentOnBehalf } from "@/lib/events/server";
import { NOTIFICATION_DAYS, NOTIFICATION_TYPE_IDS } from "@/lib/notifications/types";
import { pageFrom, pageWindow } from "@/lib/url/paging";
import { buildHref, parseSearchParams } from "@/lib/url/search-params";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("title") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function NotificationsPage(props: PageProps<"/[locale]/notifications">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Notifications {...props} />
    </Suspense>
  );
}

const PATH = "/notifications";
const LIST = "list";
const WEEK = 7 * 24 * 60 * 60 * 1000;

const filters = z.object({
  status: z.enum(["all", "unread"]).catch("all"),
  type: z.enum(NOTIFICATION_TYPE_IDS).optional().catch(undefined),
});

async function Notifications({ searchParams }: PageProps<"/[locale]/notifications">) {
  const [{ user, organization }, asked] = await Promise.all([requireOrg(), searchParams]);
  const { status, type } = parseSearchParams(filters, asked);
  const recipient = { userId: user.id, organizationId: organization.id };
  const filter = { unread: status === "unread", type };
  const [total, unread, onBehalf, t, format] = await Promise.all([
    countNotifications(recipient, filter),
    countNotifications(recipient, { unread: true }),
    currentOnBehalf(),
    getTranslations("notifications"),
    getFormatter(),
  ]);
  const window = pageWindow(pageFrom(asked.page), total);
  const notifications = await listNotifications(recipient, { ...filter, ...window });
  // A date once "2 weeks ago" says too little; no time of day, which would be the server's.
  const now = new Date();
  const when = (date: Date) =>
    now.getTime() - date.getTime() < WEEK
      ? format.relativeTime(date, now)
      : format.dateTime(date, { month: "short", day: "numeric" });
  // "all" is the page without a status, so its address stays plain.
  const params = { status: filter.unread ? status : undefined, type };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title={t("title")}
        description={t("page.description", {
          organization: organization.name,
          days: NOTIFICATION_DAYS,
        })}
        actions={
          <>
            <Link
              href="/account#notifications"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <SettingsIcon aria-hidden />
              {t("settings")}
            </Link>
            {/* Refused while someone acts on the person's behalf (api/notifications/read). */}
            {!onBehalf && <MarkAllReadButton unread={unread} variant="outline" size="sm" />}
          </>
        }
      />

      <div id={LIST} className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterPills
            label={t("filter.label")}
            value={status}
            options={[
              { value: "all", label: t("filter.all") },
              { value: "unread", label: t("unread") },
            ]}
            href={(value) =>
              buildHref(PATH, { ...params, status: value === "all" ? undefined : value })
            }
          />
          {/* A plain GET form, so the filter is in the address. */}
          <form
            key={type ?? ""}
            action={`#${LIST}`}
            aria-label={t("page.typeFilter")}
            className="flex min-w-0 items-center gap-2"
          >
            {params.status && <input type="hidden" name="status" value={params.status} />}
            <NativeSelect
              name="type"
              defaultValue={type ?? ""}
              aria-label={t("page.type")}
              className="min-w-0"
            >
              <NativeSelectOption value="">{t("page.anyType")}</NativeSelectOption>
              {NOTIFICATION_TYPE_IDS.map((id) => (
                <NativeSelectOption key={id} value={id}>
                  {t(`types.${id}.label`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button type="submit" variant="outline" size="sm">
              {t("page.apply")}
            </Button>
          </form>
        </div>

        {total > 0 ? (
          <Card className="py-2">
            <CardContent className="px-2">
              <ul className="divide-y" aria-label={t("title")}>
                {notifications.map((notification) => (
                  <li key={notification.id} className="py-0.5">
                    <NotificationLink
                      notification={notification}
                      time={when(notification.createdAt)}
                      wide
                    />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : type ? (
          <EmptyState
            variant="dashed"
            title={t("page.noMatches")}
            action={
              <Link href={PATH} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("page.clear")}
              </Link>
            }
          />
        ) : (
          <EmptyState
            variant="dashed"
            icon={<BellIcon className="size-8 text-muted-foreground" aria-hidden />}
            title={filter.unread ? t("empty") : t("page.empty")}
            description={filter.unread ? undefined : t("page.emptyHint")}
          />
        )}
        <Pagination
          pathname={PATH}
          page={window.page}
          pages={window.pages}
          params={params}
          anchor={LIST}
        />
      </div>
    </div>
  );
}
