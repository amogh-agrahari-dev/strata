import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { recalculateProjectProgress } from "@/lib/domain/progress";
import { recomputeGoalDependencies } from "@/lib/domain/dependencies";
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

    const [goals, relationships] = await Promise.all([
      db
        .select()
        .from(schema.goals)
        .where(eq(schema.goals.projectId, projectId))
        .orderBy(asc(schema.goals.sortOrder), asc(schema.goals.createdAt)),
      db
        .select()
        .from(schema.goalRelationships)
        .where(eq(schema.goalRelationships.projectId, projectId)),
    ]);

    return NextResponse.json({ goals, relationships });
  } catch (err) {
    return apiError(err);
  }
}

const createGoalSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4000).optional(),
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
  // Optional: automatically create a linked canvas node on this board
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
    const body = createGoalSchema.parse(await req.json());
    const db = await getDb();

    const goalId = `gol_${nanoid(10)}`;
    const [goal] = await db
      .insert(schema.goals)
      .values({
        id: goalId,
        projectId,
        parentGoalId: body.parentGoalId ?? null,
        title: body.title,
        description: body.description ?? "",
        status: body.status ?? "not_started",
        priority: body.priority ?? "medium",
        ownerId: body.ownerId ?? user.id,
        collaboratorIds: body.collaboratorIds ?? [],
        startDate: parseOptionalDate(body.startDate),
        dueDate: parseOptionalDate(body.dueDate),
        completionCriteria: body.completionCriteria ?? "",
        required: body.required ?? true,
        progressMode: body.progressMode ?? "auto",
        manualProgress: body.manualProgress ?? null,
        computedProgress: body.status === "completed" ? 100 : 0,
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
          nodeType: "goal",
          entityType: "goal",
          entityId: goalId,
          x: body.x ?? 180,
          y: body.y ?? 160,
          width: 310,
          height: 150,
          zIndex: 10,
          data: {},
          createdById: user.id,
        })
        .returning();
      node = createdNode;
    }

    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);
    const projectProgress = await recalculateProjectProgress(projectId);

    const [freshGoal] = await db
      .select()
      .from(schema.goals)
      .where(eq(schema.goals.id, goalId))
      .limit(1);

    if (body.ownerId && body.ownerId !== user.id) {
      await createNotification({
        userId: body.ownerId,
        workspaceId: project.workspaceId,
        projectId,
        type: "assignment",
        title: "Assigned to goal",
        message: `${user.name} assigned you to goal "${goal.title}".`,
        linkUrl: `/projects/${projectId}/goals?goalId=${goalId}`,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "created_goal",
      entityType: "goal",
      entityId: goalId,
      entityTitle: goal.title,
      metadata: { parentGoalId: goal.parentGoalId },
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      boardId: body.boardId ?? null,
      actorId: user.id,
      payload: { entityType: "goal", goalId, projectProgress },
      timestamp: Date.now(),
    });

    return NextResponse.json({ goal: freshGoal ?? goal, node, projectProgress }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
