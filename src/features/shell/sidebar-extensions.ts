import type { ComponentType } from "react";

import { WhatsNewLink } from "@/features/changelog/components/whats-new-link";

/**
 * Items at the bottom of the app's sidebar, below the main navigation: help, what's new. Each is
 * a client component rendering a `SidebarMenuItem`, in this order; the area is left out when the
 * list is empty.
 */
export const sidebarFooterItems: ComponentType[] = [WhatsNewLink];
