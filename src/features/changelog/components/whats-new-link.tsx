"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";

/** "What's new" at the bottom of the app's sidebar, leading to the changelog. */
export function WhatsNewLink() {
  const t = useTranslations("changelog");
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={t("whatsNew")}
        render={
          <Link
            href="/changelog"
            // On phones the sidebar is an overlay; close it after navigating.
            onClick={() => isMobile && setOpenMobile(false)}
          />
        }
      >
        <SparklesIcon />
        <span>{t("whatsNew")}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
