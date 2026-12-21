import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb, schema } from "@/db";
import { broadcastProject } from "@/lib/realtime/hub";

export async function logActivity(params: {
  workspaceId: string;
  projectId?: string | null;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  entityTitle?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const db = await getDb();
  const id = `act_${nanoid(12)}`;
  const [row] = await db
    .insert(schema.activityLogs)
    .values({
      id,
      workspaceId: params.workspaceId,
      projectId: params.projectId ?? null,
      actorId: params.actorId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      entityTitle: params.entityTitle ?? null,
      metadata: params.metadata ?? {},
    })
    .returning();

  if (params.projectId) {
    broadcastProject(params.projectId, {
      type: "activity_added",
      projectId: params.projectId,
      actorId: params.actorId ?? undefined,
      payload: row,
      timestamp: Date.now(),
    });
  }
  return row;
}

export async function createNotification(params: {
  userId: string;
  workspaceId?: string | null;
  projectId?: string | null;
  type:
    | "invite"
    | "assignment"
    | "mention"
    | "goal_update"
    | "deadline"
    | "comment"
    | "milestone"
    | "unblocked";
  title: string;
  message: string;
  linkUrl?: string | null;
  actorId?: string | null;
}) {
  if (params.actorId && params.actorId === params.userId) return null;

  const db = await getDb();
  const [prefs] = await db
    .select()
    .from(schema.notificationPreferences)
    .where(eq(schema.notificationPreferences.userId, params.userId))
    .limit(1);

  if (prefs) {
    if (params.type === "assignment" && !prefs.inAppAssignments) return null;
    if (params.type === "mention" && !prefs.inAppMentions) return null;
    if (params.type === "goal_update" && !prefs.inAppGoalUpdates) return null;
    if (params.type === "deadline" && !prefs.inAppDeadlines) return null;
    if (params.type === "comment" && !prefs.inAppComments) return null;
    if (params.type === "milestone" && !prefs.inAppMilestones) return null;
    if (params.type === "unblocked" && !prefs.inAppUnblocked) return null;
  }

  const [row] = await db
    .insert(schema.notifications)
    .values({
      id: `ntf_${nanoid(12)}`,
      userId: params.userId,
      workspaceId: params.workspaceId ?? null,
      projectId: params.projectId ?? null,
      type: params.type,
      title: params.title,
      message: params.message,
      linkUrl: params.linkUrl ?? null,
      actorId: params.actorId ?? null,
    })
    .returning();

  if (params.projectId) {
    broadcastProject(params.projectId, {
      type: "notification_added",
      projectId: params.projectId,
      actorId: params.actorId ?? undefined,
      payload: { userId: params.userId, notification: row },
      timestamp: Date.now(),
    });
  }

  return row;
}
