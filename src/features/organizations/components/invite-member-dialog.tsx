"use client";

import { UserPlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Role } from "@/lib/auth/roles";

import { InviteMemberForm } from "./invite-member-form";

// The members list comes first; the invite form opens on demand. It stays open after sending,
// with the result shown, so several people can be invited in a row.
export function InviteMemberDialog({
  roles,
  organization,
}: {
  roles: Role[];
  organization: string;
}) {
  const t = useTranslations("organizations.members");
  return (
    <Dialog>
      <DialogTrigger render={<Button size="sm" />}>
        <UserPlusIcon />
        {t("invite")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("inviteTitle")}</DialogTitle>
          <DialogDescription>{t("inviteDescription", { organization })}</DialogDescription>
        </DialogHeader>
        <InviteMemberForm roles={roles} />
      </DialogContent>
    </Dialog>
  );
}
