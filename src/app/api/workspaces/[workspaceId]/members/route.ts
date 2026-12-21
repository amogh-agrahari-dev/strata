import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireWorkspaceAccess } from "@/lib/auth/permissions";
import { getWorkspaceMembers } from "@/lib/domain/queries";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { apiError } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireUser();
    const { workspaceId } = await context.params;
    await requireWorkspaceAccess(user.id, workspaceId, "viewer");
    const members = await getWorkspaceMembers(workspaceId);
    return NextResponse.json({ members });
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
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireUser();
    const { workspaceId } = await context.params;
    const { workspace } = await requireWorkspaceAccess(user.id, workspaceId, "admin");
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

    const [existing] = await db
      .select({ id: schema.workspaceMembers.id })
      .from(schema.workspaceMembers)
      .where(
        and(
          eq(schema.workspaceMembers.workspaceId, workspaceId),
          eq(schema.workspaceMembers.userId, target.id)
        )
      )
      .limit(1);

    if (!existing) {
      await db.insert(schema.workspaceMembers).values({
        id: `wm_${nanoid(12)}`,
        workspaceId,
        userId: target.id,
        role: body.role,
        weeklyCapacityHours: target.weeklyCapacityHours || 40,
      });

      await createNotification({
        userId: target.id,
        workspaceId,
        type: "invite",
        title: `Added to ${workspace.name}`,
        message: `${user.name} added you to "${workspace.name}" as ${body.role.replace("_", " ")}.`,
        linkUrl: "/",
        actorId: user.id,
      });

      await logActivity({
        workspaceId,
        actorId: user.id,
        action: "added_member",
        entityType: "user",
        entityId: target.id,
        entityTitle: target.name,
        metadata: { role: body.role },
      });
    }

    return NextResponse.json(
      {
        member: {
          ...target,
          role: body.role,
          weeklyCapacityHours: target.weeklyCapacityHours || 40,
        },
        alreadyMember: Boolean(existing),
      },
      { status: existing ? 200 : 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}

const updateMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["owner", "admin", "project_manager", "member", "viewer"]).optional(),
  weeklyCapacityHours: z.number().min(1).max(120).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireUser();
    const { workspaceId } = await context.params;
    await requireWorkspaceAccess(user.id, workspaceId, "admin");
    const body = updateMemberSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(schema.workspaceMembers)
      .set({
        ...(body.role ? { role: body.role } : {}),
        ...(body.weeklyCapacityHours !== undefined
          ? { weeklyCapacityHours: body.weeklyCapacityHours }
          : {}),
      })
      .where(
        and(
          eq(schema.workspaceMembers.workspaceId, workspaceId),
          eq(schema.workspaceMembers.userId, body.userId)
        )
      )
      .returning();

    return NextResponse.json({ member: updated });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireUser();
    const { workspaceId } = await context.params;
    const { workspace } = await requireWorkspaceAccess(user.id, workspaceId, "admin");
    const url = new URL(req.url);
    const targetUserId = url.searchParams.get("userId");
    if (!targetUserId) {
      return NextResponse.json({ error: "userId required" }, { status: 400 });
    }
    if (targetUserId === workspace.ownerId) {
      return NextResponse.json({ error: "Cannot remove the workspace owner" }, { status: 400 });
    }
    const db = await getDb();
    await db
      .delete(schema.workspaceMembers)
      .where(
        and(
          eq(schema.workspaceMembers.workspaceId, workspaceId),
          eq(schema.workspaceMembers.userId, targetUserId)
        )
      );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
