import { FolderKanbanIcon, LayoutDashboardIcon, SettingsIcon } from "lucide-react";

// The app's main navigation, in the sidebar from top to bottom: add your product's pages here,
// each with its label under "shell.nav" in the messages files and an icon from lucide-react.
// src/__tests__/signed-in-routes.test.ts checks that every page under src/app/[locale]/(app) has
// an entry. `section`: the path prefix that marks the entry active (Settings has several pages).
export const NAV = [
  { href: "/dashboard", label: "dashboard", icon: LayoutDashboardIcon },
  { href: "/projects", label: "projects", icon: FolderKanbanIcon },
  {
    href: "/settings/organization",
    label: "settings",
    icon: SettingsIcon,
    section: "/settings",
  },
];
