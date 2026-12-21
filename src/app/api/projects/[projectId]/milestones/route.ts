import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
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
    const milestones = await db
      .select()
      .from(schema.milestones)
      .where(eq(schema.milestones.projectId, projectId))
      .orderBy(asc(schema.milestones.targetDate));
    return NextResponse.json({ milestones });
  } catch (err) {
    return apiError(err);
  }
}

const createMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  targetDate: z.string().nullable().optional(),
  status: z.enum(["upcoming", "in_progress", "completed", "missed"]).optional(),
  completionCriteria: z.string().max(1000).optional(),
  ownerId: z.string().nullable().optional(),
  associatedGoalIds: z.array(z.string()).optional(),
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
    const body = createMilestoneSchema.parse(await req.json());
    const db = await getDb();

    const msId = `ms_${nanoid(10)}`;
    const [milestone] = await db
      .insert(schema.milestones)
      .values({
        id: msId,
        projectId,
        title: body.title,
        description: body.description ?? "",
        targetDate: parseOptionalDate(body.targetDate),
        status: body.status ?? "upcoming",
        completionCriteria: body.completionCriteria ?? "",
        ownerId: body.ownerId ?? user.id,
        associatedGoalIds: body.associatedGoalIds ?? [],
        completedAt: body.status === "completed" ? new Date() : null,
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
          nodeType: "milestone",
          entityType: "milestone",
          entityId: msId,
          x: body.x ?? 280,
          y: body.y ?? 200,
          width: 300,
          height: 130,
          zIndex: 10,
          data: {},
          createdById: user.id,
        })
        .returning();
      node = createdNode;
    }

    if (body.status === "completed" && milestone.ownerId) {
      await createNotification({
        userId: milestone.ownerId,
        workspaceId: project.workspaceId,
        projectId,
        type: "milestone",
        title: "Milestone completed",
        message: `"${milestone.title}" was marked complete.`,
        linkUrl: `/projects/${projectId}/timeline`,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "created_milestone",
      entityType: "milestone",
      entityId: msId,
      entityTitle: milestone.title,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "milestone", milestoneId: msId },
      timestamp: Date.now(),
    });

    return NextResponse.json({ milestone, node }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
