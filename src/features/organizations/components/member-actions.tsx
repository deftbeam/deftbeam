"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { holdsRole } from "@/lib/auth/roles";

// Role picker and remove button for one member row. Rendered only for members the current
// user may manage; the server re-checks every change (Better Auth, and ./member-rules.ts).
// An admin can also manage billing ("admin,billing"): a checkbox, offered by those who may give
// the billing role, keeps the picker to one role per person.
export function MemberActions({
  memberId,
  memberName,
  role,
  current,
  roles,
}: {
  memberId: string;
  memberName: string;
  role: string;
  /** The role the picker shows (primaryRole()). */
  current: string;
  roles: { name: string; label: string }[];
}) {
  const t = useTranslations("organizations.members");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const billingId = useId();
  // Shown ticked as soon as it's clicked; put back if the change fails.
  const [managesBilling, setManagesBilling] = useState(
    current === "admin" && holdsRole(role, "billing"),
  );

  async function changeRole(next: string, billing = managesBilling) {
    const before = managesBilling;
    setManagesBilling(next === "admin" && billing);
    setPending(true);
    setError(null);
    const result = await authClient.organization.updateMemberRole({
      memberId,
      role: next === "admin" && billing ? ["admin", "billing"] : next,
    });
    setPending(false);
    if (result.error) {
      setManagesBilling(before);
      setError(errorText(result.error, t("roleFailed")));
    } else router.refresh();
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
          value={current}
          disabled={pending}
          onChange={(event) => changeRole(event.target.value)}
        >
          {roles.map((option) => (
            <NativeSelectOption key={option.name} value={option.name}>
              {option.label}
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
      {current === "admin" && roles.some((option) => option.name === "billing") && (
        <div className="flex items-center gap-2 text-xs">
          <input
            id={billingId}
            type="checkbox"
            checked={managesBilling}
            disabled={pending}
            onChange={(event) => changeRole("admin", event.target.checked)}
            className="size-4 accent-primary"
            aria-label={t("canManageBillingFor", { name: memberName })}
          />
          <label htmlFor={billingId}>{t("canManageBilling")}</label>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
