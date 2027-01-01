import { z } from "zod";

import { currentRecipient, markAllRead, markRead } from "@/features/notifications/queries";
import { env } from "@/lib/env";
import { currentOnBehalf } from "@/lib/events/server";

const body = z.union([z.object({ id: z.string().min(1) }), z.object({ all: z.literal(true) })]);

// Marks notifications read: `{ "id": "..." }` for one, `{ "all": true }` for every unread one in
// the active organization. Server Actions check the request's origin by themselves; route
// handlers don't, so this one refuses posts from other sites.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(env.NEXT_PUBLIC_APP_URL).origin) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const recipient = await currentRecipient();
  if (!recipient) return Response.json({ error: "unauthorized" }, { status: 401 });
  // What someone acting for them has looked at is still news to the person: it stays unread.
  if (await currentOnBehalf()) return Response.json({ error: "forbidden" }, { status: 403 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });

  if ("all" in parsed.data) {
    return Response.json({ ok: true, readUpTo: await markAllRead(recipient) });
  }
  if (!(await markRead(recipient, parsed.data.id))) {
    // Another person's or organization's notification answers like one that doesn't exist.
    return Response.json({ error: "not found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
