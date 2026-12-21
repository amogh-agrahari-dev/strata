import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb, schema } from "@/db";
import { requireUser, setActiveWorkspaceCookie } from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";
import { logActivity } from "@/lib/domain/activity";

export async function POST(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const user = await requireUser();
    const { token } = await context.params;
    const db = await getDb();

    const [invite] = await db
      .select()
      .from(schema.invitations)
      .where(eq(schema.invitations.token, token))
      .limit(1);

    if (!invite || invite.status !== "pending") {
      return NextResponse.json({ error: "Invitation is invalid or already used." }, { status: 404 });
    }
    if (invite.expiresAt < new Date()) {
      await db
        .update(schema.invitations)
        .set({ status: "expired" })
        .where(eq(schema.invitations.id, invite.id));
      return NextResponse.json({ error: "Invitation has expired." }, { status: 410 });
    }

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(schema.workspaceMembers)
        .where(
          and(
            eq(schema.workspaceMembers.workspaceId, invite.workspaceId),
            eq(schema.workspaceMembers.userId, user.id)
          )
        )
        .limit(1);

      if (!existing) {
        await tx.insert(schema.workspaceMembers).values({
          id: `wm_${nanoid(12)}`,
          workspaceId: invite.workspaceId,
          userId: user.id,
          role: invite.role,
          weeklyCapacityHours: user.weeklyCapacityHours || 40,
        });
      }

      if (invite.projectId) {
        const [pm] = await tx
          .select()
          .from(schema.projectMembers)
          .where(
            and(
              eq(schema.projectMembers.projectId, invite.projectId),
              eq(schema.projectMembers.userId, user.id)
            )
          )
          .limit(1);
        if (!pm) {
          await tx.insert(schema.projectMembers).values({
            id: `pm_${nanoid(12)}`,
            projectId: invite.projectId,
            userId: user.id,
            role: invite.role,
          });
        }
      }

      await tx
        .update(schema.invitations)
        .set({ status: "accepted" })
        .where(eq(schema.invitations.id, invite.id));
    });

    await setActiveWorkspaceCookie(invite.workspaceId);

    await logActivity({
      workspaceId: invite.workspaceId,
      projectId: invite.projectId,
      actorId: user.id,
      action: "joined_workspace",
      entityType: "user",
      entityId: user.id,
      entityTitle: user.name,
    });

    return NextResponse.json({
      ok: true,
      workspaceId: invite.workspaceId,
      projectId: invite.projectId,
    });
  } catch (err) {
    return apiError(err);
  }
}
