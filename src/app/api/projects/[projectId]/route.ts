import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { getProjectBundle } from "@/lib/domain/queries";
import { recalculateProjectProgress } from "@/lib/domain/progress";
import { logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError, parseOptionalDate } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { role } = await requireProjectAccess(user.id, projectId, "viewer");
    const bundle = await getProjectBundle(projectId);
    if (!bundle) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    return NextResponse.json({ ...bundle, myRole: role });
  } catch (err) {
    return apiError(err);
  }
}

const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  icon: z.string().trim().max(40).optional(),
  coverColor: z.string().trim().max(30).optional(),
  status: z.enum(["planning", "active", "on_hold", "completed", "archived"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  visibility: z.enum(["workspace", "private"]).optional(),
  category: z.string().trim().max(60).optional(),
  tags: z.array(z.string().trim().max(32)).optional(),
  startDate: z.string().optional().nullable(),
  targetDate: z.string().optional().nullable(),
  completionRule: z
    .enum(["all_required_children", "weighted_average", "manual"])
    .optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "project_manager");
    const body = updateProjectSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(schema.projects)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.coverColor !== undefined ? { coverColor: body.coverColor } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.visibility !== undefined ? { visibility: body.visibility } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
        ...(body.startDate !== undefined ? { startDate: parseOptionalDate(body.startDate) } : {}),
        ...(body.targetDate !== undefined
          ? { targetDate: parseOptionalDate(body.targetDate) }
          : {}),
        ...(body.completionRule !== undefined
          ? { completionRule: body.completionRule }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.projects.id, projectId))
      .returning();

    if (body.completionRule) {
      await recalculateProjectProgress(projectId);
    }

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "updated_project",
      entityType: "project",
      entityId: projectId,
      entityTitle: updated.name,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "project", projectId },
      timestamp: Date.now(),
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "owner");
    const db = await getDb();
    await db.delete(schema.projects).where(eq(schema.projects.id, projectId));
    await logActivity({
      workspaceId: project.workspaceId,
      projectId: null,
      actorId: user.id,
      action: "deleted_project",
      entityType: "project",
      entityId: projectId,
      entityTitle: project.name,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
