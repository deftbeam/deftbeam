import { organizationHref, safeCallbackUrl, SESSION_ENDED_PATH } from "@/lib/auth/callback-url";
import { listOrganizations } from "@/lib/auth/organization";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";

// Where the links in notification emails go (organizationHref()): on to the page `to` when the
// reader is working in the organization the email is about, else to ../switch, which asks before
// switching. A route, not a page: a page would show its placeholder first and redirect late
// (docs/pitfalls.md). Signed-out visitors sign in first (src/proxy.ts) and come back here.

export async function GET(
  request: Request,
  { params }: RouteContext<"/[locale]/organizations/[id]/open">,
) {
  const { id } = await params;
  const to = safeCallbackUrl(new URL(request.url).searchParams.get("to"));
  // A whole address on the app's own site: a path alone can hold characters a header can't. The
  // proxy adds the language.
  const goTo = (path: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: new URL(path, env.NEXT_PUBLIC_APP_URL).toString(),
        "Cache-Control": "no-store",
      },
    });

  const session = await getSession();
  if (!session) {
    const back = encodeURIComponent(organizationHref(id, to));
    return goTo(`${SESSION_ENDED_PATH}&callbackUrl=${back}`);
  }
  // Still a member, too: the session can name an organization the person was removed from.
  const isActive =
    session.session.activeOrganizationId === id &&
    (await listOrganizations()).some((organization) => organization.id === id);
  return goTo(
    isActive ? to : `/organizations/${encodeURIComponent(id)}/switch?to=${encodeURIComponent(to)}`,
  );
}
