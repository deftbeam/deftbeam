"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { SidebarLink } from "@/components/sidebar-link";

/** "What's new" at the bottom of the app's sidebar, leading to the changelog. */
export function WhatsNewLink() {
  const t = useTranslations("changelog");
  return <SidebarLink href="/changelog" label={t("whatsNew")} icon={<SparklesIcon />} />;
}
