import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const rows = await db
      .select({
        userId: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
        jobTitle: schema.users.jobTitle,
        role: schema.projectMembers.role,
        addedAt: schema.projectMembers.addedAt,
      })
      .from(schema.projectMembers)
      .innerJoin(schema.users, eq(schema.projectMembers.userId, schema.users.id))
      .where(eq(schema.projectMembers.projectId, projectId));

    return NextResponse.json({
      members: rows,
      ownerId: project.ownerId,
      workspaceId: project.workspaceId,
    });
  } catch (err) {
    return apiError(err);
  }
}

const addMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["admin", "project_manager", "member", "viewer"]).default("member"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = addMemberSchema.parse(await req.json());
    const db = await getDb();

    const [target] = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
        jobTitle: schema.users.jobTitle,
        weeklyCapacityHours: schema.users.weeklyCapacityHours,
      })
      .from(schema.users)
      .where(eq(schema.users.id, body.userId))
      .limit(1);

    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    await db.transaction(async (tx) => {
      // Ensure user also belongs to the project's workspace so they can open it
      const [wsExisting] = await tx
        .select({ id: schema.workspaceMembers.id })
        .from(schema.workspaceMembers)
        .where(
          and(
            eq(schema.workspaceMembers.workspaceId, project.workspaceId),
            eq(schema.workspaceMembers.userId, target.id)
          )
        )
        .limit(1);

      if (!wsExisting) {
        await tx.insert(schema.workspaceMembers).values({
          id: `wm_${nanoid(12)}`,
          workspaceId: project.workspaceId,
          userId: target.id,
          role: body.role === "admin" ? "member" : body.role,
          weeklyCapacityHours: target.weeklyCapacityHours || 40,
        });
      }

      const [pmExisting] = await tx
        .select({ id: schema.projectMembers.id })
        .from(schema.projectMembers)
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, target.id)
          )
        )
        .limit(1);

      if (!pmExisting) {
        await tx.insert(schema.projectMembers).values({
          id: `pm_${nanoid(12)}`,
          projectId,
          userId: target.id,
          role: body.role,
        });
      } else {
        await tx
          .update(schema.projectMembers)
          .set({ role: body.role })
          .where(eq(schema.projectMembers.id, pmExisting.id));
      }
    });

    await createNotification({
      userId: target.id,
      workspaceId: project.workspaceId,
      projectId,
      type: "invite",
      title: `Added to ${project.name}`,
      message: `${user.name} added you to "${project.name}" as ${body.role.replace("_", " ")}.`,
      linkUrl: `/projects/${projectId}/canvas`,
      actorId: user.id,
    });

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "added_collaborator",
      entityType: "user",
      entityId: target.id,
      entityTitle: target.name,
      metadata: { role: body.role },
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "project_member", userId: target.id },
      timestamp: Date.now(),
    });

    return NextResponse.json(
      {
        member: {
          userId: target.id,
          name: target.name,
          email: target.email,
          avatarColor: target.avatarColor,
          jobTitle: target.jobTitle,
          role: body.role,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "project_manager");
    const targetUserId = new URL(req.url).searchParams.get("userId");
    if (!targetUserId) {
      return NextResponse.json({ error: "userId required" }, { status: 400 });
    }
    if (targetUserId === project.ownerId) {
      return NextResponse.json(
        { error: "Cannot remove the project owner" },
        { status: 400 }
      );
    }

    const db = await getDb();
    await db
      .delete(schema.projectMembers)
      .where(
        and(
          eq(schema.projectMembers.projectId, projectId),
          eq(schema.projectMembers.userId, targetUserId)
        )
      );

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "project_member", userId: targetUserId, removed: true },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
