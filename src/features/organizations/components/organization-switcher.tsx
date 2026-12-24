"use client";

import { Building2Icon, CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

export function OrganizationSwitcher({
  organizations,
  activeId,
}: {
  /** `unread`: notifications not yet read in that organization (0 for the active one). */
  organizations: { id: string; name: string; unread?: number }[];
  activeId: string;
}) {
  const t = useTranslations("shell");
  const tn = useTranslations("notifications");
  const tOpen = useTranslations("organizations.new");
  const errorText = useAuthErrorText();
  const unreadElsewhere = organizations.some((organization) => (organization.unread ?? 0) > 0);
  const router = useRouter();
  const active = organizations.find((organization) => organization.id === activeId);

  async function switchTo(organizationId: string) {
    if (organizationId === activeId) return;
    const { error } = await authClient.organization.setActive({ organizationId });
    // The organization can refuse (a module's rule, or a membership that just ended). The menu has
    // closed by now, so a toast says why.
    if (error) {
      toast.error(errorText(error, tOpen("openFailed")));
      return;
    }
    navigateWithFullReload("/dashboard");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        // Buttons don't shrink by default; this one must, so a long name truncates instead of
        // pushing the header's icons off a phone screen.
        render={
          <Button
            variant="outline"
            size="sm"
            className="max-w-56 min-w-0 shrink gap-2"
            aria-label={t("switchOrganization")}
          />
        }
      >
        <Building2Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{active?.name ?? t("selectOrganization")}</span>
        {unreadElsewhere && (
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-primary" />
        )}
        <ChevronsUpDownIcon className="opacity-50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("organizations")}</DropdownMenuLabel>
          {organizations.map((organization) => (
            <DropdownMenuItem key={organization.id} onClick={() => switchTo(organization.id)}>
              <span className="truncate">{organization.name}</span>
              {organization.id === activeId && <CheckIcon className="ml-auto" />}
              {organization.id !== activeId && (organization.unread ?? 0) > 0 && (
                <Badge variant="secondary" className="ml-auto">
                  {tn("unreadElsewhere", { count: organization.unread ?? 0 })}
                </Badge>
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/organizations/new")}>
          <PlusIcon />
          {t("createOrganization")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
