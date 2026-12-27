import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { EmptyState } from "@/components/empty-state";
import { PageSkeleton } from "@/components/page-skeleton";
import { Pagination } from "@/components/pagination";
import { SearchForm } from "@/components/search-form";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CancelInvitationButton } from "@/features/organizations/components/cancel-invitation-button";
import { InviteMemberDialog } from "@/features/organizations/components/invite-member-dialog";
import { MemberActions } from "@/features/organizations/components/member-actions";
import { listMembers } from "@/features/organizations/members";
import { listOpenInvitations } from "@/features/organizations/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { pageFrom } from "@/lib/url/paging";
import { buildHref, parseSearchParams } from "@/lib/url/search-params";
import { cn } from "@/lib/utils";
import {
  assignableRoles,
  canManageMember,
  holdsRole,
  ownRoleLabel,
  primaryRole,
  topRole,
} from "@/lib/auth/roles";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("organizations.members");
  return { title: t("metaTitle") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function MembersPage(props: PageProps<"/[locale]/settings/members">) {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} />}>
      <Members {...props} />
    </Suspense>
  );
}

const PATH = "/settings/members";

const listSearch = z.object({
  q: z.string().trim().catch(""),
  tab: z.enum(["members", "invitations"]).optional().catch(undefined),
});

// Members and pending invitations, one list at a time (?tab=invitations) and one page of it (?page=),
// searchable (?q=): an organization can hold hundreds of members, as viewers take no seat. A plain
// GET form, so a search can be shared and reloaded.
async function Members({ searchParams }: PageProps<"/[locale]/settings/members">) {
  const [{ user, organization, member: me }, asked] = await Promise.all([
    requireOrg(),
    searchParams,
  ]);
  const { q: query, tab: askedTab } = parseSearchParams(listSearch, asked);
  const assignable = assignableRoles(me.role, organization.id);
  const canInvite = hasPermission(me, { invitation: ["create"] });
  // Withheld in some requests whatever the role (`withheldPermissions`): no role controls then.
  const canChangeMembers = hasPermission(me, { member: ["update"] });
  const [members, invitations, t, tRoles, format] = await Promise.all([
    listMembers(organization.id, query, pageFrom(asked.page)),
    listOpenInvitations(organization.id, query, pageFrom(asked.page)),
    getTranslations("organizations.members"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  // A preset's name in this language, or the organization's own role's label.
  const label = (role: string) => ownRoleLabel(role) ?? tRoles(topRole(role));
  const roles = assignable.map((name) => ({ name, label: label(name) }));

  // A search that only an invitation matches opens the invitations, unless a tab was asked for. The
  // tab goes in the address, so canceling the one that matched doesn't bring the members back.
  if (!askedTab && query && !members.total && invitations.total) {
    redirect(buildHref(PATH, { q: query, tab: "invitations" }));
  }
  const tab = askedTab ?? "members";
  const tabs = [
    // The address stays plain, except where a search would open the other tab.
    {
      id: "members",
      label: t("title"),
      count: members.total,
      href: buildHref(PATH, { q: query, tab: query ? "members" : undefined }),
    },
    {
      id: "invitations",
      label: t("pendingTitle"),
      count: invitations.total,
      href: buildHref(PATH, { q: query, tab: "invitations" }),
    },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {(invitations.all > 0 || tab === "invitations") && (
        // The line is an inset shadow, not a border: a narrow phone scrolls the row, which would clip
        // tabs that overlap a border.
        <nav
          aria-label={t("tabsLabel")}
          className="flex gap-6 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)]"
        >
          {tabs.map(({ id, label, count, href }) => (
            <Link
              key={id}
              href={href}
              scroll={false}
              aria-current={id === tab ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm font-medium whitespace-nowrap transition-colors",
                id === tab
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              {label}{" "}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs tabular-nums",
                  id === tab ? "bg-primary/10 text-primary" : "bg-muted",
                )}
              >
                {format.number(count)}
              </span>
            </Link>
          ))}
        </nav>
      )}

      {tab === "members" ? (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="grid gap-1">
              <CardTitle>{t("title")}</CardTitle>
              <CardDescription>
                {t("count", { count: members.all, organization: organization.name })}
              </CardDescription>
            </div>
            {canInvite && <InviteMemberDialog roles={roles} organization={organization.name} />}
          </CardHeader>
          <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {(members.all > 1 || query) && (
              <SearchForm
                query={query}
                pathname={PATH}
                placeholder={t("searchPlaceholder")}
                label={t("searchLabel")}
                submitVariant="outline"
                className="max-w-md"
              />
            )}
            {members.total === 0 ? (
              <EmptyState
                title={t("noMatch", { query })}
                action={
                  <Link href={PATH} className="underline">
                    {t("clearSearch")}
                  </Link>
                }
              />
            ) : (
              <Table aria-label={t("listLabel")}>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t("columns.member")}</TableHead>
                    <TableHead className="hidden sm:table-cell">{t("columns.joined")}</TableHead>
                    <TableHead className="text-right sm:w-64">{t("columns.role")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.rows.map((member) => {
                    const isMe = member.userId === user.id;
                    return (
                      <TableRow key={member.id}>
                        <TableCell className="whitespace-normal sm:min-w-48">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar>
                              {member.user.image && <AvatarImage src={member.user.image} alt="" />}
                              <AvatarFallback>
                                {member.user.name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-medium wrap-anywhere sm:truncate">
                                {member.user.name}{" "}
                                {isMe && <span className="text-muted-foreground">{t("you")}</span>}
                              </p>
                              <p className="wrap-anywhere text-muted-foreground sm:truncate">
                                {member.user.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">
                          {format.dateTime(member.createdAt, { dateStyle: "medium" })}
                        </TableCell>
                        <TableCell className="text-right">
                          {!isMe && canChangeMembers && canManageMember(me.role, member.role) ? (
                            <MemberActions
                              // Starts over when the saved role changes, as its checkbox keeps state.
                              key={member.role}
                              memberId={member.id}
                              memberName={member.user.name}
                              role={member.role}
                              current={primaryRole(member.role)}
                              roles={roles}
                            />
                          ) : (
                            <div className="flex flex-wrap justify-end gap-1">
                              <Badge variant="secondary">{label(member.role)}</Badge>
                              {topRole(member.role) !== "billing" &&
                                holdsRole(member.role, "billing") && (
                                  <Badge variant="secondary">{tRoles("billing")}</Badge>
                                )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
            <Pagination
              pathname={PATH}
              page={members.page}
              pages={members.pages}
              params={{ q: query, tab: askedTab }}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="grid gap-1">
              <CardTitle>{t("pendingTitle")}</CardTitle>
              {invitations.all > 0 && (
                <CardDescription>{t("pendingCount", { count: invitations.all })}</CardDescription>
              )}
            </div>
            {canInvite && <InviteMemberDialog roles={roles} organization={organization.name} />}
          </CardHeader>
          <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {(invitations.all > 1 || query) && (
              <SearchForm
                query={query}
                pathname={PATH}
                params={{ tab }}
                placeholder={t("pendingSearchPlaceholder")}
                label={t("pendingSearchLabel")}
                submitVariant="outline"
                className="max-w-md"
              />
            )}
            {invitations.total > 0 ? (
              <ul className="divide-y" aria-label={t("pendingLabel")}>
                {invitations.rows.map((invitation) => (
                  <li key={invitation.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{invitation.email}</p>
                      <p className="text-sm text-muted-foreground">
                        {t("expires", {
                          role: label(invitation.role ?? "member"),
                          date: format.dateTime(invitation.expiresAt, {
                            month: "short",
                            day: "numeric",
                          }),
                        })}
                      </p>
                    </div>
                    {canInvite && (
                      <CancelInvitationButton
                        invitationId={invitation.id}
                        email={invitation.email}
                      />
                    )}
                  </li>
                ))}
              </ul>
            ) : query ? (
              <EmptyState
                title={t("pendingNoMatch", { query })}
                action={
                  <Link href={buildHref(PATH, { tab })} className="underline">
                    {t("pendingClearSearch")}
                  </Link>
                }
              />
            ) : (
              <EmptyState title={t("pendingEmpty")} />
            )}
            <Pagination
              pathname={PATH}
              page={invitations.page}
              pages={invitations.pages}
              params={{ q: query, tab }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
