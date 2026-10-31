"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import type { Role } from "@/lib/auth/roles";

// Role picker and remove button for one member row. Rendered only for members the current
// user may manage; Better Auth re-checks every change on the server.
export function MemberActions({
  memberId,
  memberName,
  role,
  roles,
}: {
  memberId: string;
  memberName: string;
  role: string;
  roles: Role[];
}) {
  const t = useTranslations("organizations.members");
  const tRoles = useTranslations("roles");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function changeRole(next: Role) {
    setPending(true);
    setError(null);
    const result = await authClient.organization.updateMemberRole({ memberId, role: next });
    setPending(false);
    if (result.error) setError(errorText(result.error, t("roleFailed")));
    else router.refresh();
  }

  async function remove() {
    const result = await authClient.organization.removeMember({ memberIdOrEmail: memberId });
    if (result.error) return errorText(result.error, t("removeFailed"));
    router.refresh();
    return null;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <NativeSelect
          size="sm"
          aria-label={t("roleFor", { name: memberName })}
          value={role}
          disabled={pending}
          onChange={(event) => changeRole(event.target.value as Role)}
        >
          {roles.map((option) => (
            <NativeSelectOption key={option} value={option}>
              {tRoles(option)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <ConfirmAction
          size="sm"
          triggerLabel={t("remove")}
          title={t("removeTitle", { name: memberName })}
          description={t("removeDescription")}
          confirmLabel={t("removeConfirm")}
          onConfirm={remove}
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
