import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const url = new URL(req.url);
    const entityType = url.searchParams.get("entityType");
    const entityId = url.searchParams.get("entityId");

    if (!entityType || !entityId) {
      return NextResponse.json({ locations: [] });
    }

    const rows = await db
      .select({
        nodeId: schema.canvasNodes.id,
        boardId: schema.canvasNodes.boardId,
        boardName: schema.canvasBoards.name,
        x: schema.canvasNodes.x,
        y: schema.canvasNodes.y,
      })
      .from(schema.canvasNodes)
      .innerJoin(schema.canvasBoards, eq(schema.canvasNodes.boardId, schema.canvasBoards.id))
      .where(
        and(
          eq(schema.canvasNodes.projectId, projectId),
          eq(
            schema.canvasNodes.entityType,
            entityType as "goal" | "task" | "milestone" | "document"
          ),
          eq(schema.canvasNodes.entityId, entityId)
        )
      );

    return NextResponse.json({ locations: rows });
  } catch (err) {
    return apiError(err);
  }
}

const placeSchema = z.object({
  boardId: z.string().min(1),
  entityType: z.enum(["goal", "task", "milestone", "document"]),
  entityId: z.string().min(1),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "member");
    const body = placeSchema.parse(await req.json());
    const db = await getDb();

    // Prevent accidental duplicate node for same entity on the same board
    const [existing] = await db
      .select()
      .from(schema.canvasNodes)
      .where(
        and(
          eq(schema.canvasNodes.boardId, body.boardId),
          eq(schema.canvasNodes.entityType, body.entityType),
          eq(schema.canvasNodes.entityId, body.entityId)
        )
      )
      .limit(1);

    if (existing) {
      return NextResponse.json({ node: existing, alreadyExists: true });
    }

    const [node] = await db
      .insert(schema.canvasNodes)
      .values({
        id: `nod_${nanoid(10)}`,
        boardId: body.boardId,
        projectId,
        nodeType: body.entityType,
        entityType: body.entityType,
        entityId: body.entityId,
        x: 160 + Math.round(Math.random() * 140),
        y: 160 + Math.round(Math.random() * 120),
        width: body.entityType === "goal" ? 310 : 290,
        height: body.entityType === "goal" ? 150 : 120,
        zIndex: 10,
        data: {},
        createdById: user.id,
      })
      .returning();

    broadcastProject(projectId, {
      type: "canvas_updated",
      projectId,
      boardId: body.boardId,
      actorId: user.id,
      payload: { placedNode: node },
      timestamp: Date.now(),
    });

    return NextResponse.json({ node, alreadyExists: false }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
