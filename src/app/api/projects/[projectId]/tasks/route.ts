import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { recalculateProjectProgress } from "@/lib/domain/progress";
import { recomputeGoalDependencies, recomputeTaskDependencies } from "@/lib/domain/dependencies";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError, parseOptionalDate } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const [tasks, dependencies, checklists] = await Promise.all([
      db
        .select()
        .from(schema.tasks)
        .where(eq(schema.tasks.projectId, projectId))
        .orderBy(asc(schema.tasks.sortOrder), asc(schema.tasks.createdAt)),
      db
        .select()
        .from(schema.taskDependencies)
        .where(eq(schema.taskDependencies.projectId, projectId)),
      db
        .select({
          id: schema.taskChecklists.id,
          taskId: schema.taskChecklists.taskId,
          title: schema.taskChecklists.title,
          completed: schema.taskChecklists.completed,
          sortOrder: schema.taskChecklists.sortOrder,
        })
        .from(schema.taskChecklists)
        .innerJoin(schema.tasks, eq(schema.taskChecklists.taskId, schema.tasks.id))
        .where(eq(schema.tasks.projectId, projectId))
        .orderBy(asc(schema.taskChecklists.sortOrder)),
    ]);

    return NextResponse.json({ tasks, dependencies, checklists });
  } catch (err) {
    return apiError(err);
  }
}

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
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
  boardId: z.string().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = createTaskSchema.parse(await req.json());
    const db = await getDb();

    const taskId = `tsk_${nanoid(10)}`;
    const [task] = await db
      .insert(schema.tasks)
      .values({
        id: taskId,
        projectId,
        goalId: body.goalId ?? null,
        title: body.title,
        description: body.description ?? "",
        status: body.status ?? "todo",
        priority: body.priority ?? "medium",
        assigneeId: body.assigneeId ?? null,
        collaboratorIds: body.collaboratorIds ?? [],
        startDate: parseOptionalDate(body.startDate),
        dueDate: parseOptionalDate(body.dueDate),
        estimatedHours: body.estimatedHours ?? null,
        tags: body.tags ?? [],
        createdById: user.id,
      })
      .returning();

    let node = null;
    if (body.boardId) {
      const [createdNode] = await db
        .insert(schema.canvasNodes)
        .values({
          id: `nod_${nanoid(10)}`,
          boardId: body.boardId,
          projectId,
          nodeType: "task",
          entityType: "task",
          entityId: taskId,
          x: body.x ?? 220,
          y: body.y ?? 220,
          width: 300,
          height: 120,
          zIndex: 10,
          data: {},
          createdById: user.id,
        })
        .returning();
      node = createdNode;
    }

    await recomputeTaskDependencies(projectId, project.workspaceId, user.id);
    const projectProgress = await recalculateProjectProgress(projectId);
    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);

    if (body.assigneeId && body.assigneeId !== user.id) {
      await createNotification({
        userId: body.assigneeId,
        workspaceId: project.workspaceId,
        projectId,
        type: "assignment",
        title: "New task assigned",
        message: `${user.name} assigned "${task.title}" to you.`,
        linkUrl: `/projects/${projectId}/tasks?taskId=${taskId}`,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "created_task",
      entityType: "task",
      entityId: taskId,
      entityTitle: task.title,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      boardId: body.boardId ?? null,
      actorId: user.id,
      payload: { entityType: "task", taskId, projectProgress },
      timestamp: Date.now(),
    });

    return NextResponse.json({ task, node, projectProgress }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
