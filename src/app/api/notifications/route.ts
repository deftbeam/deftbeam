import { currentRecipient, listNotifications } from "@/features/notifications/queries";

// The notification bell's data, fetched when a page opens and every minute while it's visible.
// Notifications of the active organization only, like every other org-owned read.
export async function GET() {
  const recipient = await currentRecipient();
  if (!recipient) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { items, unread } = await listNotifications(recipient);
  return Response.json({ items, unread }, { headers: { "Cache-Control": "no-store" } });
}
