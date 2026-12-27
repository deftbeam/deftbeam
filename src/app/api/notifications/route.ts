import type { NextRequest } from "next/server";

import {
  countNotifications,
  currentRecipient,
  listNotifications,
} from "@/features/notifications/queries";

/** What the bell lists; older ones are on /notifications. */
const BELL_SIZE = 20;

// The notification bell's data, fetched when a page opens and every minute while it's visible:
// the newest notifications (`?unread=1` for the newest unread ones) and how many are unread in all.
// Notifications of the active organization only, like every other org-owned read.
export async function GET(request: NextRequest) {
  const recipient = await currentRecipient();
  if (!recipient) return Response.json({ error: "unauthorized" }, { status: 401 });

  const unreadOnly = request.nextUrl.searchParams.get("unread") === "1";
  const [items, unread] = await Promise.all([
    listNotifications(recipient, { unread: unreadOnly, limit: BELL_SIZE }),
    countNotifications(recipient, { unread: true }),
  ]);
  return Response.json({ items, unread }, { headers: { "Cache-Control": "no-store" } });
}
