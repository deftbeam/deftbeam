"use client";

import { HomeIcon, LayoutDashboardIcon, LogOutIcon, UserIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { useIsMobile } from "@/hooks/use-mobile";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

import { useAuthErrorText } from "../error-text";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** A link other features add to the menu (see `userMenuLinks` in src/features/extensions.ts). */
export type UserMenuLink = { href: string; label: string; icon: React.ReactNode };

export function UserMenu({
  user,
  links = [],
  phoneItems,
}: {
  user: { name: string; email: string; image?: string | null };
  links?: UserMenuLink[];
  /** Header controls that move into this menu on phones, where the header has no room. */
  phoneItems?: React.ReactNode;
}) {
  const t = useTranslations("shell");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const isMobile = useIsMobile();

  async function signOut() {
    const { error } = await authClient.signOut();
    // Still signed in: leaving for /sign-in would look like it worked.
    if (error) {
      toast.error(errorText(error, t("signOutFailed")));
      return;
    }
    navigateWithFullReload("/sign-in");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={t("accountMenu")}
          />
        }
      >
        <Avatar>
          {user.image && <AvatarImage src={user.image} alt="" />}
          <AvatarFallback>{initials(user.name) || "?"}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <div className="truncate font-medium text-foreground">{user.name}</div>
            <div className="truncate text-xs font-normal">{user.email}</div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/account")}>
          <UserIcon />
          {t("accountSettings")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard")}>
          <LayoutDashboardIcon />
          {t("backToWorkspace")}
        </DropdownMenuItem>
        {links.map((link) => (
          <DropdownMenuItem key={link.href} onClick={() => router.push(link.href)}>
            {link.icon}
            {link.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onClick={() => router.push("/")}>
          <HomeIcon />
          {t("backToHome")}
        </DropdownMenuItem>
        {isMobile && phoneItems && (
          <>
            <DropdownMenuSeparator />
            {phoneItems}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOutIcon />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
