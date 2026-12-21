import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { requireWorkspaceAccess } from "@/lib/auth/permissions";
import { getAccessibleProjects } from "@/lib/domain/queries";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { apiError, parseOptionalDate } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const workspaceId =
      url.searchParams.get("workspaceId") || (await getActiveWorkspaceId(user.id));
    if (!workspaceId) {
      return NextResponse.json({ projects: [] });
    }
    await requireWorkspaceAccess(user.id, workspaceId, "viewer");
    const projects = await getAccessibleProjects(workspaceId, user.id);
    return NextResponse.json({ projects, workspaceId });
  } catch (err) {
    return apiError(err);
  }
}

const createProjectSchema = z.object({
  workspaceId: z.string().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  icon: z.string().trim().max(40).optional(),
  coverColor: z.string().trim().max(30).optional(),
  coverImage: z.string().trim().max(500).optional().nullable(),
  status: z.enum(["planning", "active", "on_hold", "completed", "archived"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  visibility: z.enum(["workspace", "private"]).optional(),
  category: z.string().trim().max(60).optional(),
  tags: z.array(z.string().trim().max(32)).optional(),
  ownerId: z.string().optional(),
  collaboratorIds: z.array(z.string()).optional(),
  startDate: z.string().optional().nullable(),
  targetDate: z.string().optional().nullable(),
  completionRule: z
    .enum(["all_required_children", "weighted_average", "manual"])
    .optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createProjectSchema.parse(await req.json());
    const workspaceId = body.workspaceId || (await getActiveWorkspaceId(user.id));
    if (!workspaceId) {
      return NextResponse.json({ error: "No active workspace" }, { status: 400 });
    }
    await requireWorkspaceAccess(user.id, workspaceId, "member");

    const db = await getDb();
    const projectId = `prj_${nanoid(12)}`;
    const defaultBoardId = `brd_${nanoid(10)}`;
    const ownerId = body.ownerId || user.id;

    const [project] = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(schema.projects)
        .values({
          id: projectId,
          workspaceId,
          name: body.name,
          description: body.description ?? "",
          icon: body.icon ?? "layers",
          coverColor: body.coverColor ?? "#4f46e5",
          coverImage: body.coverImage ?? null,
          status: body.status ?? "active",
          priority: body.priority ?? "medium",
          visibility: body.visibility ?? "workspace",
          category: body.category ?? "Product",
          tags: body.tags ?? [],
          ownerId,
          startDate: parseOptionalDate(body.startDate),
          targetDate: parseOptionalDate(body.targetDate),
          completionRule: body.completionRule ?? "all_required_children",
          computedProgress: 0,
        })
        .returning();

      await tx.insert(schema.projectMembers).values({
        id: `pm_${nanoid(12)}`,
        projectId,
        userId: ownerId,
        role: "owner",
      });

      const collabs = [...new Set(body.collaboratorIds ?? [])].filter((id) => id !== ownerId);
      for (const cid of collabs) {
        const [wsExisting] = await tx
          .select({ id: schema.workspaceMembers.id })
          .from(schema.workspaceMembers)
          .where(
            and(
              eq(schema.workspaceMembers.workspaceId, workspaceId),
              eq(schema.workspaceMembers.userId, cid)
            )
          )
          .limit(1);
        if (!wsExisting) {
          await tx.insert(schema.workspaceMembers).values({
            id: `wm_${nanoid(12)}`,
            workspaceId,
            userId: cid,
            role: "member",
            weeklyCapacityHours: 40,
          });
        }
        await tx.insert(schema.projectMembers).values({
          id: `pm_${nanoid(12)}`,
          projectId,
          userId: cid,
          role: "member",
        });
      }

      // Create default visual canvas board for the project
      await tx.insert(schema.canvasBoards).values({
        id: defaultBoardId,
        projectId,
        name: "Overall Project Roadmap",
        description: "Primary visual planning canvas for goals, workflows, and milestones.",
        icon: "map",
        isDefault: true,
        viewportX: 80,
        viewportY: 60,
        viewportZoom: 0.9,
        sortOrder: 0,
        version: 1,
        createdById: user.id,
      });

      return inserted;
    });

    for (const cid of body.collaboratorIds ?? []) {
      await createNotification({
        userId: cid,
        workspaceId,
        projectId,
        type: "invite",
        title: `Added to ${body.name}`,
        message: `${user.name} added you as a collaborator on "${body.name}".`,
        linkUrl: `/projects/${projectId}/canvas`,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId,
      projectId,
      actorId: user.id,
      action: "created_project",
      entityType: "project",
      entityId: projectId,
      entityTitle: body.name,
    });

    return NextResponse.json({ project, defaultBoardId }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
