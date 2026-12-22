"use client";

import { SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";

/**
 * One link in a sidebar menu: icon and label, the label as a tooltip while the sidebar is
 * collapsed, and the current page marked. `children` go beside the link (a `SidebarMenuBadge`).
 */
export function SidebarLink({
  href,
  label,
  icon,
  active = false,
  children,
}: {
  href: string;
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  children?: React.ReactNode;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={active}
        tooltip={label}
        render={
          <Link
            href={href}
            aria-current={active ? "page" : undefined}
            // On phones the sidebar is an overlay; close it after navigating.
            onClick={() => isMobile && setOpenMobile(false)}
          />
        }
      >
        {icon}
        <span>{label}</span>
      </SidebarMenuButton>
      {children}
    </SidebarMenuItem>
  );
}
