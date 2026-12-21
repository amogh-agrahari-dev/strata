import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireWorkspaceAccess } from "@/lib/auth/permissions";
import { apiError } from "@/lib/api-utils";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireUser();
    const { workspaceId } = await context.params;
    await requireWorkspaceAccess(user.id, workspaceId, "admin");
    const body = updateSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(schema.workspaces)
      .set({
        ...(body.name ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.workspaces.id, workspaceId))
      .returning();

    return NextResponse.json({ workspace: updated });
  } catch (err) {
    return apiError(err);
  }
}
