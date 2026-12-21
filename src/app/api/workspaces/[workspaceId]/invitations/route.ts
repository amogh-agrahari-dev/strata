import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireWorkspaceAccess } from "@/lib/auth/permissions";
import { generateToken } from "@/lib/auth/password";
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
    const db = await getDb();

    const rows = await db
      .select()
      .from(schema.invitations)
      .where(eq(schema.invitations.workspaceId, workspaceId))
      .orderBy(desc(schema.invitations.createdAt));

    return NextResponse.json({ invitations: rows });
  } catch (err) {
    return apiError(err);
  }
}

const inviteSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(["admin", "project_manager", "member", "viewer"]).default("member"),
  projectId: z.string().optional().nullable(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireUser();
    const { workspaceId } = await context.params;
    const { workspace } = await requireWorkspaceAccess(user.id, workspaceId, "admin");
    const body = inviteSchema.parse(await req.json());
    const email = body.email.toLowerCase();
    const db = await getDb();

    const token = generateToken(18);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [invitation] = await db
      .insert(schema.invitations)
      .values({
        id: `inv_${nanoid(12)}`,
        workspaceId,
        projectId: body.projectId ?? null,
        email,
        role: body.role,
        token,
        invitedById: user.id,
        status: "pending",
        expiresAt,
      })
      .returning();

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin;
    const inviteUrl = `${baseUrl}/invite/${token}`;

    // If the invited user already exists, send them an in-app notification too
    const [existingUser] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (existingUser) {
      await createNotification({
        userId: existingUser.id,
        workspaceId,
        projectId: body.projectId ?? null,
        type: "invite",
        title: `Invited to ${workspace.name}`,
        message: `${user.name} invited you to join ${workspace.name} as ${body.role.replace("_", " ")}.`,
        linkUrl: `/invite/${token}`,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId,
      projectId: body.projectId ?? null,
      actorId: user.id,
      action: "invited_member",
      entityType: "invitation",
      entityId: invitation.id,
      entityTitle: email,
      metadata: { role: body.role },
    });

    return NextResponse.json({ invitation, inviteUrl }, { status: 201 });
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
    await requireWorkspaceAccess(user.id, workspaceId, "admin");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const db = await getDb();
    await db
      .update(schema.invitations)
      .set({ status: "revoked" })
      .where(eq(schema.invitations.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
