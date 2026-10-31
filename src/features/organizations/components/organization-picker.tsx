"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

// Shown on the "no active organization" screen when the user already belongs to some.
export function OrganizationPicker({
  organizations,
}: {
  organizations: { id: string; name: string }[];
}) {
  const [pending, setPending] = useState<string | null>(null);

  async function open(organizationId: string) {
    setPending(organizationId);
    const { error } = await authClient.organization.setActive({ organizationId });
    // Reset even on success: Next.js keeps this page's state for back-navigation.
    setPending(null);
    if (error) return;
    navigateWithFullReload("/dashboard");
  }

  return (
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
  );
}
