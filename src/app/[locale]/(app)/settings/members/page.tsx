import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CancelInvitationButton } from "@/features/organizations/components/cancel-invitation-button";
import { InviteMemberDialog } from "@/features/organizations/components/invite-member-dialog";
import { MemberActions } from "@/features/organizations/components/member-actions";
import { listMembers, listOpenInvitations } from "@/features/organizations/queries";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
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
export default function MembersPage() {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} />}>
      <Members />
    </Suspense>
  );
}

async function Members() {
  const { user, organization, member: me } = await requireOrg();
  const assignable = assignableRoles(me.role, organization.id);
  const canInvite = hasPermission(me, { invitation: ["create"] });
  // Withheld in some requests whatever the role (`withheldPermissions`): no role controls then.
  const canChangeMembers = hasPermission(me, { member: ["update"] });
  const [members, invitations, t, tRoles, format] = await Promise.all([
    listMembers(organization.id),
    listOpenInvitations(organization.id),
    getTranslations("organizations.members"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  // A preset's name in this language, or the organization's own role's label.
  const label = (role: string) => ownRoleLabel(role) ?? tRoles(topRole(role));
  const roles = assignable.map((name) => ({ name, label: label(name) }));

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="grid gap-1">
            <CardTitle>{t("title")}</CardTitle>
            <CardDescription>
              {t("count", { count: members.length, organization: organization.name })}
            </CardDescription>
          </div>
          {canInvite && <InviteMemberDialog roles={roles} organization={organization.name} />}
        </CardHeader>
        <CardContent>
          <ul className="divide-y" aria-label={t("listLabel")}>
            {members.map((member) => {
              const isMe = member.userId === user.id;
              return (
                <li key={member.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar>
                      {member.user.image && <AvatarImage src={member.user.image} alt="" />}
                      <AvatarFallback>{member.user.name.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-medium wrap-anywhere sm:truncate">
                        {member.user.name}{" "}
                        {isMe && <span className="text-muted-foreground">{t("you")}</span>}
                      </p>
                      <p className="text-sm wrap-anywhere text-muted-foreground sm:truncate">
                        {member.user.email}
                      </p>
                    </div>
                  </div>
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
                      {topRole(member.role) !== "billing" && holdsRole(member.role, "billing") && (
                        <Badge variant="secondary">{tRoles("billing")}</Badge>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {invitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("pendingTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y" aria-label={t("pendingLabel")}>
              {invitations.map((invitation) => (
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
                    <CancelInvitationButton invitationId={invitation.id} email={invitation.email} />
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
