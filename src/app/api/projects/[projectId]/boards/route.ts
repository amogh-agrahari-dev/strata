import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const boards = await db
      .select()
      .from(schema.canvasBoards)
      .where(eq(schema.canvasBoards.projectId, projectId))
      .orderBy(asc(schema.canvasBoards.sortOrder), asc(schema.canvasBoards.createdAt));

    return NextResponse.json({ boards });
  } catch (err) {
    return apiError(err);
  }
}

const createBoardSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(400).optional(),
  icon: z.string().trim().max(40).optional(),
  duplicateFromBoardId: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = createBoardSchema.parse(await req.json());
    const db = await getDb();

    const existing = await db
      .select({ id: schema.canvasBoards.id })
      .from(schema.canvasBoards)
      .where(eq(schema.canvasBoards.projectId, projectId));

    const newBoardId = `brd_${nanoid(10)}`;

    const board = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(schema.canvasBoards)
        .values({
          id: newBoardId,
          projectId,
          name: body.name,
          description: body.description ?? "",
          icon: body.icon ?? "layout-grid",
          isDefault: existing.length === 0,
          sortOrder: existing.length,
          version: 1,
          createdById: user.id,
        })
        .returning();

      if (body.duplicateFromBoardId) {
        const [srcFrames, srcNodes, srcEdges] = await Promise.all([
          tx
            .select()
            .from(schema.canvasFrames)
            .where(eq(schema.canvasFrames.boardId, body.duplicateFromBoardId)),
          tx
            .select()
            .from(schema.canvasNodes)
            .where(eq(schema.canvasNodes.boardId, body.duplicateFromBoardId)),
          tx
            .select()
            .from(schema.canvasEdges)
            .where(eq(schema.canvasEdges.boardId, body.duplicateFromBoardId)),
        ]);

        const frameIdMap = new Map<string, string>();
        for (const f of srcFrames) {
          const nid = `frm_${nanoid(10)}`;
          frameIdMap.set(f.id, nid);
          await tx.insert(schema.canvasFrames).values({
            ...f,
            id: nid,
            boardId: newBoardId,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }

        const nodeIdMap = new Map<string, string>();
        for (const n of srcNodes) {
          const nid = `nod_${nanoid(10)}`;
          nodeIdMap.set(n.id, nid);
          await tx.insert(schema.canvasNodes).values({
            ...n,
            id: nid,
            boardId: newBoardId,
            frameId: n.frameId ? (frameIdMap.get(n.frameId) ?? null) : null,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }

        for (const e of srcEdges) {
          const src = nodeIdMap.get(e.sourceNodeId);
          const tgt = nodeIdMap.get(e.targetNodeId);
          if (!src || !tgt) continue;
          await tx.insert(schema.canvasEdges).values({
            ...e,
            id: `edg_${nanoid(10)}`,
            boardId: newBoardId,
            sourceNodeId: src,
            targetNodeId: tgt,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }

      return inserted;
    });

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: body.duplicateFromBoardId ? "duplicated_board" : "created_board",
      entityType: "board",
      entityId: board.id,
      entityTitle: board.name,
    });

    broadcastProject(projectId, {
      type: "board_updated",
      projectId,
      boardId: board.id,
      actorId: user.id,
      payload: { action: "created", board },
      timestamp: Date.now(),
    });

    return NextResponse.json({ board }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
