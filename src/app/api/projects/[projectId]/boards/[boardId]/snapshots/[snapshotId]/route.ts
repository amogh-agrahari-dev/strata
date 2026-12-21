import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { restoreBoardSnapshot } from "@/lib/domain/snapshots";
import { logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: {
    params: Promise<{ projectId: string; boardId: string; snapshotId: string }>;
  }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId, snapshotId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const [snapshot] = await db
      .select()
      .from(schema.canvasSnapshots)
      .where(
        and(
          eq(schema.canvasSnapshots.id, snapshotId),
          eq(schema.canvasSnapshots.boardId, boardId)
        )
      )
      .limit(1);

    if (!snapshot) return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    return NextResponse.json({ snapshot });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(
  _req: Request,
  context: {
    params: Promise<{ projectId: string; boardId: string; snapshotId: string }>;
  }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId, snapshotId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");

    const restored = await restoreBoardSnapshot({
      snapshotId,
      boardId,
      projectId,
      actorId: user.id,
    });

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "restored_snapshot",
      entityType: "snapshot",
      entityId: restored.id,
      entityTitle: restored.name,
      metadata: { boardId, versionNumber: restored.versionNumber },
    });

    broadcastProject(projectId, {
      type: "canvas_updated",
      projectId,
      boardId,
      actorId: user.id,
      payload: { restoredSnapshotId: snapshotId },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true, restored });
  } catch (err) {
    return apiError(err);
  }
}
