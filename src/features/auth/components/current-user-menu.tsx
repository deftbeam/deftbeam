import { userMenuLinks } from "@/features/extensions";
import { requireUser } from "@/lib/auth/session";

import { UserMenu, type UserMenuLink } from "./user-menu";

// Server wrapper that reads the session; render it inside a <Suspense> boundary.
export async function CurrentUserMenu({ phoneItems }: { phoneItems?: React.ReactNode }) {
  const user = await requireUser();
  const links = await Promise.all(userMenuLinks.map((link) => link(user)));
  return (
    <UserMenu
      user={{ name: user.name, email: user.email, image: user.image }}
      links={links.filter((link): link is UserMenuLink => link !== null)}
      phoneItems={phoneItems}
    />
  );
}
