import "server-only";

import { headers } from "next/headers";

import { auth } from "./server";

// Profile pictures and organization logos are stored on the user and organization records that
// Better Auth owns, so they're set through it (and its permission checks), never with direct SQL.

/** Sets or clears the signed-in user's picture. */
export async function setUserImage(image: string | null) {
  await auth.api.updateUser({ body: { image }, headers: await headers() });
}

/** Sets or clears an organization's logo; Better Auth checks the signed-in user may. */
export async function setOrganizationLogo(organizationId: string, logo: string | null) {
  await auth.api.updateOrganization({
    body: { organizationId, data: { logo } },
    headers: await headers(),
  });
}
