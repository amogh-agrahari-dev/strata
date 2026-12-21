import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb, schema } from "@/db";
import type { SnapshotPayload } from "@/db/schema";

export async function captureBoardSnapshot(params: {
  boardId: string;
  projectId: string;
  name: string;
  description?: string;
  isAuto?: boolean;
  createdById?: string | null;
}) {
  const db = await getDb();
  const [board] = await db
    .select()
    .from(schema.canvasBoards)
    .where(eq(schema.canvasBoards.id, params.boardId))
    .limit(1);

  if (!board) throw new Error("Board not found");

  const [frames, nodes, edges, lastSnap] = await Promise.all([
    db.select().from(schema.canvasFrames).where(eq(schema.canvasFrames.boardId, params.boardId)),
    db.select().from(schema.canvasNodes).where(eq(schema.canvasNodes.boardId, params.boardId)),
    db.select().from(schema.canvasEdges).where(eq(schema.canvasEdges.boardId, params.boardId)),
    db
      .select({ versionNumber: schema.canvasSnapshots.versionNumber })
      .from(schema.canvasSnapshots)
      .where(eq(schema.canvasSnapshots.boardId, params.boardId))
      .orderBy(desc(schema.canvasSnapshots.versionNumber))
      .limit(1),
  ]);

  const versionNumber = (lastSnap[0]?.versionNumber ?? 0) + 1;
  const payload: SnapshotPayload = {
    boardMeta: {
      name: board.name,
      description: board.description,
      viewportX: board.viewportX,
      viewportY: board.viewportY,
      viewportZoom: board.viewportZoom,
    },
    frames: frames.map((f) => ({
      id: f.id,
      title: f.title,
      color: f.color,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      collapsed: f.collapsed,
      zIndex: f.zIndex,
    })),
    nodes: nodes.map((n) => ({
      id: n.id,
      frameId: n.frameId,
      nodeType: n.nodeType,
      entityType: n.entityType,
      entityId: n.entityId,
      x: n.x,
      y: n.y,
      width: n.width,
      height: n.height,
      zIndex: n.zIndex,
      style: n.style,
      data: n.data,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      sourceNodeId: e.sourceNodeId,
      targetNodeId: e.targetNodeId,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
      edgeType: e.edgeType,
      lineStyle: e.lineStyle,
      arrowEnd: e.arrowEnd,
      arrowStart: e.arrowStart,
      color: e.color,
      label: e.label,
      semanticType: e.semanticType,
      dependencyType: e.dependencyType,
      mandatory: e.mandatory,
      linkedRelId: e.linkedRelId,
    })),
  };

  const [snapshot] = await db
    .insert(schema.canvasSnapshots)
    .values({
      id: `snap_${nanoid(12)}`,
      boardId: params.boardId,
      projectId: params.projectId,
      name: params.name,
      description: params.description ?? "",
      isAuto: params.isAuto ?? false,
      versionNumber,
      payload,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      frameCount: frames.length,
      createdById: params.createdById ?? null,
    })
    .returning();

  return snapshot;
}

export interface SnapshotDiff {
  nodesAdded: number;
  nodesRemoved: number;
  nodesMoved: number;
  nodesModified: number;
  edgesAdded: number;
  edgesRemoved: number;
  framesAdded: number;
  framesRemoved: number;
  details: Array<{
    kind: "node" | "edge" | "frame";
    change: "added" | "removed" | "moved" | "modified";
    id: string;
    label: string;
  }>;
}

export function diffSnapshots(base: SnapshotPayload, target: SnapshotPayload): SnapshotDiff {
  const details: SnapshotDiff["details"] = [];
  const baseNodes = new Map(base.nodes.map((n) => [String(n.id), n]));
  const targetNodes = new Map(target.nodes.map((n) => [String(n.id), n]));

  let nodesAdded = 0;
  let nodesRemoved = 0;
  let nodesMoved = 0;
  let nodesModified = 0;

  for (const [id, tn] of targetNodes) {
    const bn = baseNodes.get(id);
    const label = String((tn.data as Record<string, unknown> | undefined)?.title ?? tn.nodeType ?? id);
    if (!bn) {
      nodesAdded++;
      details.push({ kind: "node", change: "added", id, label });
    } else {
      const moved =
        Math.round(Number(bn.x)) !== Math.round(Number(tn.x)) ||
        Math.round(Number(bn.y)) !== Math.round(Number(tn.y)) ||
        Math.round(Number(bn.width)) !== Math.round(Number(tn.width)) ||
        Math.round(Number(bn.height)) !== Math.round(Number(tn.height));
      const modified =
        JSON.stringify(bn.data ?? {}) !== JSON.stringify(tn.data ?? {}) ||
        JSON.stringify(bn.style ?? {}) !== JSON.stringify(tn.style ?? {});
      if (moved) {
        nodesMoved++;
        details.push({ kind: "node", change: "moved", id, label });
      }
      if (modified) {
        nodesModified++;
        details.push({ kind: "node", change: "modified", id, label });
      }
    }
  }
  for (const [id, bn] of baseNodes) {
    if (!targetNodes.has(id)) {
      nodesRemoved++;
      const label = String((bn.data as Record<string, unknown> | undefined)?.title ?? bn.nodeType ?? id);
      details.push({ kind: "node", change: "removed", id, label });
    }
  }

  const baseEdges = new Map(base.edges.map((e) => [String(e.id), e]));
  const targetEdges = new Map(target.edges.map((e) => [String(e.id), e]));
  let edgesAdded = 0;
  let edgesRemoved = 0;
  for (const [id, te] of targetEdges) {
    if (!baseEdges.has(id)) {
      edgesAdded++;
      details.push({ kind: "edge", change: "added", id, label: String(te.label || te.semanticType || "Connection") });
    }
  }
  for (const [id, be] of baseEdges) {
    if (!targetEdges.has(id)) {
      edgesRemoved++;
      details.push({ kind: "edge", change: "removed", id, label: String(be.label || be.semanticType || "Connection") });
    }
  }

  const baseFrames = new Map(base.frames.map((f) => [String(f.id), f]));
  const targetFrames = new Map(target.frames.map((f) => [String(f.id), f]));
  let framesAdded = 0;
  let framesRemoved = 0;
  for (const [id, tf] of targetFrames) {
    if (!baseFrames.has(id)) {
      framesAdded++;
      details.push({ kind: "frame", change: "added", id, label: String(tf.title || "Frame") });
    }
  }
  for (const [id, bf] of baseFrames) {
    if (!targetFrames.has(id)) {
      framesRemoved++;
      details.push({ kind: "frame", change: "removed", id, label: String(bf.title || "Frame") });
    }
  }

  return {
    nodesAdded,
    nodesRemoved,
    nodesMoved,
    nodesModified,
    edgesAdded,
    edgesRemoved,
    framesAdded,
    framesRemoved,
    details,
  };
}

/**
 * Restores VISUAL board layout (frames, nodes, edges, viewport) inside a transaction.
 * IMPORTANT: Strictly never overwrites live Goal/Task/Milestone execution entities!
 */
export async function restoreBoardSnapshot(params: {
  snapshotId: string;
  boardId: string;
  projectId: string;
  actorId: string;
}) {
  const db = await getDb();
  const [snap] = await db
    .select()
    .from(schema.canvasSnapshots)
    .where(eq(schema.canvasSnapshots.id, params.snapshotId))
    .limit(1);

  if (!snap || snap.boardId !== params.boardId) {
    throw new Error("Snapshot not found for this board");
  }

  // Save a safety auto-snapshot before overwriting current board layout
  await captureBoardSnapshot({
    boardId: params.boardId,
    projectId: params.projectId,
    name: `Before restore: ${snap.name}`,
    description: "Automatic safety checkpoint created prior to restoring a snapshot.",
    isAuto: true,
    createdById: params.actorId,
  });

  const payload = snap.payload;

  await db.transaction(async (tx) => {
    await tx.delete(schema.canvasEdges).where(eq(schema.canvasEdges.boardId, params.boardId));
    await tx.delete(schema.canvasNodes).where(eq(schema.canvasNodes.boardId, params.boardId));
    await tx.delete(schema.canvasFrames).where(eq(schema.canvasFrames.boardId, params.boardId));

    const validFrameIds = new Set<string>();
    for (const f of payload.frames) {
      const id = String(f.id);
      validFrameIds.add(id);
      await tx.insert(schema.canvasFrames).values({
        id,
        boardId: params.boardId,
        projectId: params.projectId,
        title: String(f.title ?? "Section"),
        color: String(f.color ?? "#6366f1"),
        x: Number(f.x ?? 0),
        y: Number(f.y ?? 0),
        width: Number(f.width ?? 560),
        height: Number(f.height ?? 380),
        collapsed: Boolean(f.collapsed ?? false),
        zIndex: Number(f.zIndex ?? 0),
      });
    }

    const validNodeIds = new Set<string>();
    for (const n of payload.nodes) {
      const id = String(n.id);
      validNodeIds.add(id);
      const frameId = n.frameId && validFrameIds.has(String(n.frameId)) ? String(n.frameId) : null;
      await tx.insert(schema.canvasNodes).values({
        id,
        boardId: params.boardId,
        projectId: params.projectId,
        frameId,
        nodeType: String(n.nodeType) as typeof schema.canvasNodes.$inferInsert.nodeType,
        entityType: (n.entityType as typeof schema.canvasNodes.$inferInsert.entityType) ?? null,
        entityId: n.entityId ? String(n.entityId) : null,
        x: Number(n.x ?? 100),
        y: Number(n.y ?? 100),
        width: Number(n.width ?? 280),
        height: Number(n.height ?? 148),
        zIndex: Number(n.zIndex ?? 10),
        style: (n.style as Record<string, unknown>) ?? {},
        data: (n.data as Record<string, unknown>) ?? {},
        createdById: params.actorId,
      });
    }

    for (const e of payload.edges) {
      const src = String(e.sourceNodeId);
      const tgt = String(e.targetNodeId);
      if (!validNodeIds.has(src) || !validNodeIds.has(tgt)) continue;
      await tx.insert(schema.canvasEdges).values({
        id: String(e.id),
        boardId: params.boardId,
        projectId: params.projectId,
        sourceNodeId: src,
        targetNodeId: tgt,
        sourceHandle: e.sourceHandle ? String(e.sourceHandle) : null,
        targetHandle: e.targetHandle ? String(e.targetHandle) : null,
        edgeType: (e.edgeType as typeof schema.canvasEdges.$inferInsert.edgeType) ?? "smoothstep",
        lineStyle: (e.lineStyle as typeof schema.canvasEdges.$inferInsert.lineStyle) ?? "solid",
        arrowEnd: e.arrowEnd !== false,
        arrowStart: Boolean(e.arrowStart ?? false),
        color: String(e.color ?? "#64748b"),
        label: e.label ? String(e.label) : "",
        semanticType:
          (e.semanticType as typeof schema.canvasEdges.$inferInsert.semanticType) ?? "depends_on",
        dependencyType:
          (e.dependencyType as typeof schema.canvasEdges.$inferInsert.dependencyType) ?? null,
        mandatory: e.mandatory !== false,
        linkedRelId: e.linkedRelId ? String(e.linkedRelId) : null,
      });
    }

    const [currentBoard] = await tx
      .select({ version: schema.canvasBoards.version })
      .from(schema.canvasBoards)
      .where(eq(schema.canvasBoards.id, params.boardId))
      .limit(1);

    await tx
      .update(schema.canvasBoards)
      .set({
        viewportX: payload.boardMeta.viewportX,
        viewportY: payload.boardMeta.viewportY,
        viewportZoom: payload.boardMeta.viewportZoom,
        version: (currentBoard?.version ?? 1) + 1,
        updatedAt: new Date(),
      })
      .where(eq(schema.canvasBoards.id, params.boardId));
  });

  return snap;
}
