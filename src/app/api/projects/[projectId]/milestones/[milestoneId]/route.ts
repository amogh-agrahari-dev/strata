import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError, parseOptionalDate } from "@/lib/api-utils";

const updateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  targetDate: z.string().nullable().optional(),
  status: z.enum(["upcoming", "in_progress", "completed", "missed"]).optional(),
  completionCriteria: z.string().max(1000).optional(),
  ownerId: z.string().nullable().optional(),
  associatedGoalIds: z.array(z.string()).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; milestoneId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, milestoneId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = updateSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(schema.milestones)
      .set({
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.targetDate !== undefined
          ? { targetDate: parseOptionalDate(body.targetDate) }
          : {}),
        ...(body.status !== undefined
          ? {
              status: body.status,
              completedAt: body.status === "completed" ? new Date() : null,
            }
          : {}),
        ...(body.completionCriteria !== undefined
          ? { completionCriteria: body.completionCriteria }
          : {}),
        ...(body.ownerId !== undefined ? { ownerId: body.ownerId } : {}),
        ...(body.associatedGoalIds !== undefined
          ? { associatedGoalIds: body.associatedGoalIds }
          : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.milestones.id, milestoneId),
          eq(schema.milestones.projectId, projectId)
        )
      )
      .returning();

    if (!updated) return NextResponse.json({ error: "Milestone not found" }, { status: 404 });

    if (body.status === "completed") {
      await logActivity({
        workspaceId: project.workspaceId,
        projectId,
        actorId: user.id,
        action: "completed_milestone",
        entityType: "milestone",
        entityId: milestoneId,
        entityTitle: updated.title,
      });
      if (updated.ownerId && updated.ownerId !== user.id) {
        await createNotification({
          userId: updated.ownerId,
          workspaceId: project.workspaceId,
          projectId,
          type: "milestone",
          title: "Milestone completed",
          message: `${user.name} completed milestone "${updated.title}".`,
          linkUrl: `/projects/${projectId}/timeline`,
          actorId: user.id,
        });
      }
    }

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "milestone", milestoneId },
      timestamp: Date.now(),
    });

    return NextResponse.json({ milestone: updated });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ projectId: string; milestoneId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, milestoneId } = await context.params;
    await requireProjectAccess(user.id, projectId, "member");
    const db = await getDb();

    await db
      .delete(schema.canvasNodes)
      .where(
        and(
          eq(schema.canvasNodes.projectId, projectId),
          eq(schema.canvasNodes.entityType, "milestone"),
          eq(schema.canvasNodes.entityId, milestoneId)
        )
      );
    await db
      .delete(schema.milestones)
      .where(
        and(
          eq(schema.milestones.id, milestoneId),
          eq(schema.milestones.projectId, projectId)
        )
      );

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "milestone", milestoneId, deleted: true },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
