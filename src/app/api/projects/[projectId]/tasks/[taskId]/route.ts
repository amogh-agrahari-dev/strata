import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { recalculateProjectProgress } from "@/lib/domain/progress";
import {
  recomputeGoalDependencies,
  recomputeTaskDependencies,
} from "@/lib/domain/dependencies";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError, parseOptionalDate } from "@/lib/api-utils";

const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  goalId: z.string().nullable().optional(),
  status: z
    .enum(["backlog", "todo", "in_progress", "in_review", "completed"])
    .optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  assigneeId: z.string().nullable().optional(),
  collaboratorIds: z.array(z.string()).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  estimatedHours: z.number().min(0).max(2000).nullable().optional(),
  tags: z.array(z.string().max(32)).optional(),
  addChecklistItem: z.string().trim().min(1).max(200).optional(),
  toggleChecklistItem: z
    .object({ id: z.string(), completed: z.boolean() })
    .optional(),
  deleteChecklistItemId: z.string().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; taskId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, taskId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = updateTaskSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(schema.tasks)
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)))
      .limit(1);

    if (!existing) return NextResponse.json({ error: "Task not found" }, { status: 404 });

    // Enforce mandatory Finish-to-Start dependency rule when moving to in_progress/completed
    if (
      body.status &&
      (body.status === "in_progress" || body.status === "in_review" || body.status === "completed") &&
      existing.isBlocked
    ) {
      return NextResponse.json(
        {
          error:
            existing.blockedReason ||
            "This task is blocked by an incomplete mandatory prerequisite.",
          blocked: true,
        },
        { status: 409 }
      );
    }

    if (body.addChecklistItem) {
      await db.insert(schema.taskChecklists).values({
        id: `chk_${nanoid(10)}`,
        taskId,
        title: body.addChecklistItem,
        completed: false,
        sortOrder: 99,
      });
    }
    if (body.toggleChecklistItem) {
      await db
        .update(schema.taskChecklists)
        .set({ completed: body.toggleChecklistItem.completed })
        .where(
          and(
            eq(schema.taskChecklists.id, body.toggleChecklistItem.id),
            eq(schema.taskChecklists.taskId, taskId)
          )
        );
    }
    if (body.deleteChecklistItemId) {
      await db
        .delete(schema.taskChecklists)
        .where(
          and(
            eq(schema.taskChecklists.id, body.deleteChecklistItemId),
            eq(schema.taskChecklists.taskId, taskId)
          )
        );
    }

    await db
      .update(schema.tasks)
      .set({
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.goalId !== undefined ? { goalId: body.goalId } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.assigneeId !== undefined ? { assigneeId: body.assigneeId } : {}),
        ...(body.collaboratorIds !== undefined
          ? { collaboratorIds: body.collaboratorIds }
          : {}),
        ...(body.startDate !== undefined ? { startDate: parseOptionalDate(body.startDate) } : {}),
        ...(body.dueDate !== undefined ? { dueDate: parseOptionalDate(body.dueDate) } : {}),
        ...(body.estimatedHours !== undefined
          ? { estimatedHours: body.estimatedHours }
          : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.tasks.id, taskId));

    // Cascade dependency unblocking & goal/project progress recalculation!
    await recomputeTaskDependencies(projectId, project.workspaceId, user.id);
    const projectProgress = await recalculateProjectProgress(projectId);
    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);

    const [updated] = await db
      .select()
      .from(schema.tasks)
      .where(eq(schema.tasks.id, taskId))
      .limit(1);

    if (
      body.assigneeId &&
      body.assigneeId !== existing.assigneeId &&
      body.assigneeId !== user.id
    ) {
      await createNotification({
        userId: body.assigneeId,
        workspaceId: project.workspaceId,
        projectId,
        type: "assignment",
        title: "Task assigned to you",
        message: `${user.name} assigned "${updated?.title ?? existing.title}" to you.`,
        linkUrl: `/projects/${projectId}/tasks?taskId=${taskId}`,
        actorId: user.id,
      });
    }

    const action =
      body.status === "completed"
        ? "completed_task"
        : body.dueDate !== undefined && String(body.dueDate) !== String(existing.dueDate)
          ? "changed_deadline"
          : body.assigneeId !== undefined && body.assigneeId !== existing.assigneeId
            ? "assigned_member"
            : "updated_task";

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action,
      entityType: "task",
      entityId: taskId,
      entityTitle: updated?.title ?? existing.title,
      metadata: body.status ? { status: body.status } : {},
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "task", taskId, projectProgress },
      timestamp: Date.now(),
    });

    const checklist = await db
      .select()
      .from(schema.taskChecklists)
      .where(eq(schema.taskChecklists.taskId, taskId));

    return NextResponse.json({ task: updated, checklist, projectProgress });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ projectId: string; taskId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, taskId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(schema.tasks)
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Task not found" }, { status: 404 });

    await db
      .delete(schema.canvasNodes)
      .where(
        and(
          eq(schema.canvasNodes.projectId, projectId),
          eq(schema.canvasNodes.entityType, "task"),
          eq(schema.canvasNodes.entityId, taskId)
        )
      );
    await db.delete(schema.tasks).where(eq(schema.tasks.id, taskId));

    await recomputeTaskDependencies(projectId, project.workspaceId, user.id);
    const projectProgress = await recalculateProjectProgress(projectId);
    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "deleted_task",
      entityType: "task",
      entityId: taskId,
      entityTitle: existing.title,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "task", taskId, deleted: true, projectProgress },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true, projectProgress });
  } catch (err) {
    return apiError(err);
  }
}
