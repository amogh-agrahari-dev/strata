import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

const updateBoardSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(400).optional(),
  icon: z.string().trim().max(40).optional(),
  isDefault: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; boardId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId } = await context.params;
    await requireProjectAccess(user.id, projectId, "member");
    const body = updateBoardSchema.parse(await req.json());
    const db = await getDb();

    if (body.isDefault) {
      await db
        .update(schema.canvasBoards)
        .set({ isDefault: false })
        .where(eq(schema.canvasBoards.projectId, projectId));
    }

    const [board] = await db
      .update(schema.canvasBoards)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.canvasBoards.id, boardId),
          eq(schema.canvasBoards.projectId, projectId)
        )
      )
      .returning();

    if (!board) return NextResponse.json({ error: "Board not found" }, { status: 404 });

    broadcastProject(projectId, {
      type: "board_updated",
      projectId,
      boardId,
      actorId: user.id,
      payload: { action: "updated", board },
      timestamp: Date.now(),
    });

    return NextResponse.json({ board });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ projectId: string; boardId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId } = await context.params;
    await requireProjectAccess(user.id, projectId, "project_manager");
    const db = await getDb();

    const allBoards = await db
      .select({ id: schema.canvasBoards.id })
      .from(schema.canvasBoards)
      .where(eq(schema.canvasBoards.projectId, projectId));

    if (allBoards.length <= 1) {
      return NextResponse.json(
        { error: "A project must keep at least one canvas board." },
        { status: 400 }
      );
    }

    await db
      .delete(schema.canvasBoards)
      .where(
        and(
          eq(schema.canvasBoards.id, boardId),
          eq(schema.canvasBoards.projectId, projectId)
        )
      );

    broadcastProject(projectId, {
      type: "board_updated",
      projectId,
      boardId,
      actorId: user.id,
      payload: { action: "deleted", boardId },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
