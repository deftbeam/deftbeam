"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import { FormMessage } from "@/components/form-message";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { holdsRole } from "@/lib/auth/roles";

type RoleChoice = { role: string; billing: boolean };

// Role picker and remove button for one member row. Rendered only for members the current
// user may manage; the server re-checks every change (Better Auth, and
// lib/auth/internal/member-rules.ts). An admin can also manage billing ("admin,billing"): a checkbox, offered by those who may give
// the billing role, keeps the picker to one role per person. A new role takes effect at once,
// so picking one (or ticking the box) asks first, naming the role before and after.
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
  const tConfirm = useTranslations("confirm");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposed, setProposed] = useState<RoleChoice | null>(null);
  const billingId = useId();
  const managesBilling = current === "admin" && holdsRole(role, "billing");

  const describe = ({ role: name, billing }: RoleChoice) => {
    const label = roles.find((option) => option.name === name)?.label ?? name;
    return name === "admin" && billing ? t("roleWithBilling", { role: label }) : label;
  };

  function propose(choice: RoleChoice) {
    setError(null);
    setProposed(choice);
  }

  async function changeRole(choice: RoleChoice) {
    setPending(true);
    setError(null);
    const result = await authClient.organization.updateMemberRole({
      memberId,
      role: choice.role === "admin" && choice.billing ? ["admin", "billing"] : choice.role,
    });
    setPending(false);
    if (result.error) {
      setError(errorText(result.error, t("roleFailed")));
      return;
    }
    setProposed(null);
    router.refresh();
  }

  async function remove() {
    const result = await authClient.organization.removeMember({ memberIdOrEmail: memberId });
    if (result.error) return errorText(result.error, t("removeFailed"));
    router.refresh();
    return null;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {/* One above the other on a phone, so Remove isn't off the side of the screen. */}
      <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
        <NativeSelect
          size="sm"
          // Its own width: in the members table a narrow screen would squeeze it to nothing.
          className="w-32 shrink-0 sm:w-36"
          aria-label={t("roleFor", { name: memberName })}
          // Stays on the current role until the change is confirmed and saved.
          value={current}
          disabled={pending}
          onChange={(event) =>
            propose({
              role: event.target.value,
              billing: event.target.value === "admin" && managesBilling,
            })
          }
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
          <Checkbox
            id={billingId}
            checked={managesBilling}
            disabled={pending}
            onCheckedChange={(checked) => propose({ role: "admin", billing: checked })}
            aria-label={t("canManageBillingFor", { name: memberName })}
          />
          <label htmlFor={billingId} className="cursor-pointer text-left">
            {t("canManageBilling")}
          </label>
        </div>
      )}

      <AlertDialog
        open={proposed !== null}
        onOpenChange={(open, details) => {
          if (pending) return details.cancel();
          if (!open) setProposed(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("changeRoleTitle", { name: memberName })}</AlertDialogTitle>
            <AlertDialogDescription>
              {proposed &&
                t("changeRoleDescription", {
                  from: describe({ role: current, billing: managesBilling }),
                  to: describe(proposed),
                })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{tConfirm("cancel")}</AlertDialogCancel>
            <Button disabled={pending} onClick={() => proposed && changeRole(proposed)}>
              {pending && <Spinner />}
              {t("changeRoleConfirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
