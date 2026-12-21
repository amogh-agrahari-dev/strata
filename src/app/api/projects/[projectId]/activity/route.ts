import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { apiError } from "@/lib/api-utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const url = new URL(req.url);
    const limit = Math.min(100, Math.max(10, Number(url.searchParams.get("limit") ?? 40)));
    const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));

    const rows = await db
      .select({
        id: schema.activityLogs.id,
        action: schema.activityLogs.action,
        entityType: schema.activityLogs.entityType,
        entityId: schema.activityLogs.entityId,
        entityTitle: schema.activityLogs.entityTitle,
        metadata: schema.activityLogs.metadata,
        createdAt: schema.activityLogs.createdAt,
        actorName: schema.users.name,
        actorColor: schema.users.avatarColor,
        actorEmail: schema.users.email,
      })
      .from(schema.activityLogs)
      .leftJoin(schema.users, eq(schema.activityLogs.actorId, schema.users.id))
      .where(eq(schema.activityLogs.projectId, projectId))
      .orderBy(desc(schema.activityLogs.createdAt))
      .limit(limit)
      .offset(offset);

    return NextResponse.json({ activities: rows, hasMore: rows.length === limit });
  } catch (err) {
    return apiError(err);
  }
}
