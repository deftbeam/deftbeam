"use client";

import { ChevronDownIcon, UsersIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { navigateWithFullReload } from "@/lib/navigation";

import { viewAs } from "../actions";

/**
 * The banner's "View as" menu: the sandbox's other members, to see the app with their role. The
 * switch loads the dashboard in full, so no page kept for back-navigation shows the old account.
 */
export function ViewAsMenu({ people }: { people: { id: string; name: string; role: string }[] }) {
  const t = useTranslations("demo.banner");
  const [pending, startTransition] = useTransition();

  function choose(id: string) {
    startTransition(async () => {
      const result = await viewAs(id);
      if (result.status === "switched") navigateWithFullReload(result.href);
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="secondary" size="sm" disabled={pending} />}>
        {pending ? <Spinner /> : <UsersIcon />}
        {t("viewAs")}
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("viewAsHint")}</DropdownMenuLabel>
          {people.map((person) => (
            <DropdownMenuItem key={person.id} onClick={() => choose(person.id)}>
              <span className="truncate font-medium">{person.name}</span>
              <span className="ml-auto shrink-0 pl-4 text-muted-foreground">{person.role}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
