import type { ComponentType } from "react";

// What features add to the project form (a Client Component, so these run in the browser).
// Server-side additions to other pages are in src/features/extensions.ts.

export type ProjectDescriptionToolProps = {
  /** The name typed so far. */
  getName: () => string;
  /** Replaces the description; the person can still edit it before saving. */
  setDescription: (text: string) => void;
};

/** Tools under the description field, such as one that drafts it. Empty in a fresh copy. */
export const projectDescriptionTools: ComponentType<ProjectDescriptionToolProps>[] = [];
