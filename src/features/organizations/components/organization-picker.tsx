"use client";

import { ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormMessage } from "@/components/form-message";
import { Spinner } from "@/components/ui/spinner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

// Shown on the "no active organization" screen when the user already belongs to some, and by an
// email's link to another organization than the active one.
export function OrganizationPicker({
  organizations,
  to = "/dashboard",
}: {
  organizations: { id: string; name: string }[];
  /** The page to open in it. */
  to?: string;
}) {
  const t = useTranslations("organizations.new");
  const errorText = useAuthErrorText();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(organizationId: string) {
    setPending(organizationId);
    setError(null);
    const result = await authClient.organization.setActive({ organizationId });
    setPending(null);
    // The organization can refuse (a module's rule, or a membership that just ended); say why.
    if (result.error) return setError(errorText(result.error, t("openFailed")));
    navigateWithFullReload(to, { replace: true });
  }

  return (
    <div className="grid gap-3">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <ul className="divide-y rounded-lg border">
        {organizations.map((organization) => (
          <li key={organization.id}>
            <button
              type="button"
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-muted disabled:opacity-50"
              disabled={pending !== null}
              onClick={() => open(organization.id)}
            >
              <span className="font-medium">{organization.name}</span>
              {pending === organization.id ? <Spinner /> : <ChevronRightIcon className="size-4" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
