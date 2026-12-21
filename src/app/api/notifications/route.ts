import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();

    const rows = await db
      .select({
        id: schema.notifications.id,
        type: schema.notifications.type,
        title: schema.notifications.title,
        message: schema.notifications.message,
        linkUrl: schema.notifications.linkUrl,
        read: schema.notifications.read,
        createdAt: schema.notifications.createdAt,
        actorName: schema.users.name,
        actorColor: schema.users.avatarColor,
      })
      .from(schema.notifications)
      .leftJoin(schema.users, eq(schema.notifications.actorId, schema.users.id))
      .where(eq(schema.notifications.userId, user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(50);

    const unreadCount = rows.filter((r) => !r.read).length;
    return NextResponse.json({ notifications: rows, unreadCount });
  } catch (err) {
    return apiError(err);
  }
}

const markSchema = z.object({
  id: z.string().optional(),
  markAllRead: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = markSchema.parse(await req.json());
    const db = await getDb();

    if (body.markAllRead) {
      await db
        .update(schema.notifications)
        .set({ read: true })
        .where(eq(schema.notifications.userId, user.id));
    } else if (body.id) {
      await db
        .update(schema.notifications)
        .set({ read: true })
        .where(
          and(
            eq(schema.notifications.id, body.id),
            eq(schema.notifications.userId, user.id)
          )
        );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
