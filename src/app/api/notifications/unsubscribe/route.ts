import { env } from "@/lib/env";
import { turnOffEmail } from "@/lib/notifications/server";
import { createLogger } from "@/lib/logger";
import { readUnsubscribeToken } from "@/lib/notifications/unsubscribe";

const log = createLogger("notifications");

// The List-Unsubscribe address in notification emails. Mail providers POST to it when someone
// presses their own "Unsubscribe" button (RFC 8058 one-click), without cookies: the signed token
// in the URL says who and what. Opening it in a browser shows the confirmation page instead, so
// link scanners that fetch every URL in an email can't unsubscribe anyone.

export async function POST(request: Request) {
  const target = readUnsubscribeToken(
    env.BETTER_AUTH_SECRET,
    new URL(request.url).searchParams.get("token"),
  );
  if (!target) return new Response("Invalid unsubscribe link", { status: 400 });

  try {
    await turnOffEmail(target.userId, target.type);
  } catch (error) {
    // The account was deleted since the email was sent: nothing left to unsubscribe.
    log.warn("unsubscribe failed", { error });
  }
  return new Response("Unsubscribed");
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const page = new URL("/unsubscribe", env.NEXT_PUBLIC_APP_URL);
  page.searchParams.set("token", token);
  return Response.redirect(page, 303);
}
