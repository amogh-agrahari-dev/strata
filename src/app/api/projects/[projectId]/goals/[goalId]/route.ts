import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import {
  assertNoGoalParentCycle,
  recomputeGoalDependencies,
} from "@/lib/domain/dependencies";
import { recalculateProjectProgress } from "@/lib/domain/progress";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError, parseOptionalDate } from "@/lib/api-utils";

const updateGoalSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  parentGoalId: z.string().nullable().optional(),
  status: z
    .enum(["not_started", "in_progress", "at_risk", "blocked", "completed"])
    .optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  ownerId: z.string().nullable().optional(),
  collaboratorIds: z.array(z.string()).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  completionCriteria: z.string().max(1000).optional(),
  required: z.boolean().optional(),
  progressMode: z.enum(["auto", "manual"]).optional(),
  manualProgress: z.number().min(0).max(100).nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; goalId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, goalId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = updateGoalSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(schema.goals)
      .where(and(eq(schema.goals.id, goalId), eq(schema.goals.projectId, projectId)))
      .limit(1);

    if (!existing) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

    if (body.parentGoalId !== undefined) {
      await assertNoGoalParentCycle(projectId, goalId, body.parentGoalId);
    }

    await db
      .update(schema.goals)
      .set({
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.parentGoalId !== undefined ? { parentGoalId: body.parentGoalId } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.ownerId !== undefined ? { ownerId: body.ownerId } : {}),
        ...(body.collaboratorIds !== undefined
          ? { collaboratorIds: body.collaboratorIds }
          : {}),
        ...(body.startDate !== undefined ? { startDate: parseOptionalDate(body.startDate) } : {}),
        ...(body.dueDate !== undefined ? { dueDate: parseOptionalDate(body.dueDate) } : {}),
        ...(body.completionCriteria !== undefined
          ? { completionCriteria: body.completionCriteria }
          : {}),
        ...(body.required !== undefined ? { required: body.required } : {}),
        ...(body.progressMode !== undefined ? { progressMode: body.progressMode } : {}),
        ...(body.manualProgress !== undefined ? { manualProgress: body.manualProgress } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.goals.id, goalId));

    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);
    const projectProgress = await recalculateProjectProgress(projectId);

    const [updated] = await db
      .select()
      .from(schema.goals)
      .where(eq(schema.goals.id, goalId))
      .limit(1);

    if (updated?.ownerId && updated.ownerId !== user.id && (body.status || body.dueDate !== undefined)) {
      await createNotification({
        userId: updated.ownerId,
        workspaceId: project.workspaceId,
        projectId,
        type: "goal_update",
        title: "Goal updated",
        message: `${user.name} updated "${updated.title}".`,
        linkUrl: `/projects/${projectId}/goals?goalId=${goalId}`,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: body.status === "completed" ? "completed_goal" : "updated_goal",
      entityType: "goal",
      entityId: goalId,
      entityTitle: updated?.title ?? existing.title,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "goal", goalId, projectProgress },
      timestamp: Date.now(),
    });

    return NextResponse.json({ goal: updated, projectProgress });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ projectId: string; goalId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, goalId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const cascade = new URL(req.url).searchParams.get("cascade") === "true";
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(schema.goals)
      .where(and(eq(schema.goals.id, goalId), eq(schema.goals.projectId, projectId)))
      .limit(1);

    if (!existing) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

    let idsToDelete = [goalId];

    if (cascade) {
      // Collect full nested sub-goal subtree to delete cleanly
      const allGoals = await db
        .select({ id: schema.goals.id, parentGoalId: schema.goals.parentGoalId })
        .from(schema.goals)
        .where(eq(schema.goals.projectId, projectId));
      const childrenMap = new Map<string, string[]>();
      for (const g of allGoals) {
        if (!g.parentGoalId) continue;
        const list = childrenMap.get(g.parentGoalId) ?? [];
        list.push(g.id);
        childrenMap.set(g.parentGoalId, list);
      }
      const stack = [goalId];
      const collected = new Set<string>([goalId]);
      while (stack.length > 0) {
        const curr = stack.pop()!;
        for (const childId of childrenMap.get(curr) ?? []) {
          if (!collected.has(childId)) {
            collected.add(childId);
            stack.push(childId);
          }
        }
      }
      idsToDelete = Array.from(collected);
    } else {
      // Re-parent direct children to the deleted goal's parent (preserving sub-tree!)
      await db
        .update(schema.goals)
        .set({ parentGoalId: existing.parentGoalId })
        .where(eq(schema.goals.parentGoalId, goalId));
    }

    // Remove canvas nodes referencing deleted goals so no dangling references remain
    await db
      .delete(schema.canvasNodes)
      .where(
        and(
          eq(schema.canvasNodes.projectId, projectId),
          eq(schema.canvasNodes.entityType, "goal"),
          inArray(schema.canvasNodes.entityId, idsToDelete)
        )
      );

    await db.delete(schema.goals).where(inArray(schema.goals.id, idsToDelete));
    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);
    const projectProgress = await recalculateProjectProgress(projectId);

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "deleted_goal",
      entityType: "goal",
      entityId: goalId,
      entityTitle: existing.title,
      metadata: { cascade, deletedCount: idsToDelete.length },
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "goal", goalId, deleted: true, projectProgress },
      timestamp: Date.now(),
    });

    return NextResponse.json({
      ok: true,
      deletedCount: idsToDelete.length,
      projectProgress,
    });
  } catch (err) {
    return apiError(err);
  }
}
