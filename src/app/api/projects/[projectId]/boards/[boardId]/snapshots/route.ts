import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { captureBoardSnapshot, diffSnapshots } from "@/lib/domain/snapshots";
import { logActivity } from "@/lib/domain/activity";
import { apiError } from "@/lib/api-utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string; boardId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const url = new URL(req.url);
    const compareA = url.searchParams.get("compareA");
    const compareB = url.searchParams.get("compareB");

    if (compareA && compareB) {
      const [snapA] = await db
        .select()
        .from(schema.canvasSnapshots)
        .where(eq(schema.canvasSnapshots.id, compareA))
        .limit(1);
      const [snapB] = await db
        .select()
        .from(schema.canvasSnapshots)
        .where(eq(schema.canvasSnapshots.id, compareB))
        .limit(1);
      if (!snapA || !snapB) {
        return NextResponse.json({ error: "Snapshots not found" }, { status: 404 });
      }
      return NextResponse.json({
        diff: diffSnapshots(snapA.payload, snapB.payload),
        base: { id: snapA.id, name: snapA.name, versionNumber: snapA.versionNumber },
        target: { id: snapB.id, name: snapB.name, versionNumber: snapB.versionNumber },
      });
    }

    const rows = await db
      .select({
        id: schema.canvasSnapshots.id,
        boardId: schema.canvasSnapshots.boardId,
        name: schema.canvasSnapshots.name,
        description: schema.canvasSnapshots.description,
        isAuto: schema.canvasSnapshots.isAuto,
        versionNumber: schema.canvasSnapshots.versionNumber,
        nodeCount: schema.canvasSnapshots.nodeCount,
        edgeCount: schema.canvasSnapshots.edgeCount,
        frameCount: schema.canvasSnapshots.frameCount,
        createdAt: schema.canvasSnapshots.createdAt,
        creatorName: schema.users.name,
        creatorColor: schema.users.avatarColor,
      })
      .from(schema.canvasSnapshots)
      .leftJoin(schema.users, eq(schema.canvasSnapshots.createdById, schema.users.id))
      .where(eq(schema.canvasSnapshots.boardId, boardId))
      .orderBy(desc(schema.canvasSnapshots.versionNumber));

    return NextResponse.json({ snapshots: rows });
  } catch (err) {
    return apiError(err);
  }
}

const createSnapshotSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  isAuto: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string; boardId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = createSnapshotSchema.parse(await req.json());

    const snapshot = await captureBoardSnapshot({
      boardId,
      projectId,
      name: body.name,
      description: body.description,
      isAuto: body.isAuto ?? false,
      createdById: user.id,
    });

    if (!body.isAuto) {
      await logActivity({
        workspaceId: project.workspaceId,
        projectId,
        actorId: user.id,
        action: "created_snapshot",
        entityType: "snapshot",
        entityId: snapshot.id,
        entityTitle: snapshot.name,
        metadata: { boardId, versionNumber: snapshot.versionNumber },
      });
    }

    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
