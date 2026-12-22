import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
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

    // Non-goal entities: place single node (preventing duplicates on same board)
    if (body.entityType !== "goal") {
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
        return NextResponse.json({
          node: existing,
          alreadyExists: true,
          addedNodesCount: 0,
          addedEdgesCount: 0,
        });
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
          width: 290,
          height: 120,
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

      return NextResponse.json(
        { node, alreadyExists: false, addedNodesCount: 1, addedEdgesCount: 0 },
        { status: 201 }
      );
    }

    // GOAL PLACEMENT: automatically add the goal AND all nested descendant sub-goals
    // arranged as a clean non-overlapping left-to-right tree with connected "Sub-goal" edges!
    const [allGoals, boardNodes, boardEdges] = await Promise.all([
      db
        .select()
        .from(schema.goals)
        .where(eq(schema.goals.projectId, projectId))
        .orderBy(asc(schema.goals.sortOrder), asc(schema.goals.createdAt)),
      db
        .select()
        .from(schema.canvasNodes)
        .where(eq(schema.canvasNodes.boardId, body.boardId)),
      db
        .select()
        .from(schema.canvasEdges)
        .where(eq(schema.canvasEdges.boardId, body.boardId)),
    ]);

    const goalMap = new Map(allGoals.map((g) => [g.id, g]));
    if (!goalMap.has(body.entityId)) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    const childrenByParent = new Map<string, typeof allGoals>();
    for (const g of allGoals) {
      if (!g.parentGoalId) continue;
      const list = childrenByParent.get(g.parentGoalId) ?? [];
      list.push(g);
      childrenByParent.set(g.parentGoalId, list);
    }

    // Map already-placed goal entities on this board so we NEVER duplicate nodes
    const existingGoalNode = new Map<string, (typeof boardNodes)[number]>();
    for (const n of boardNodes) {
      if (n.entityType === "goal" && n.entityId) {
        existingGoalNode.set(n.entityId, n);
      }
    }

    // Track already-existing edge pairs to prevent duplicate connectors
    const existingEdgePairs = new Set(
      boardEdges.map((e) => `${e.sourceNodeId}->${e.targetNodeId}`)
    );

    // Compute subtree leaf-heights for clean vertical centering
    const leafSpan = new Map<string, number>();
    const visitedSpan = new Set<string>();
    function calcSpan(gid: string): number {
      if (leafSpan.has(gid)) return leafSpan.get(gid)!;
      if (visitedSpan.has(gid)) return 1;
      visitedSpan.add(gid);
      const kids = childrenByParent.get(gid) ?? [];
      const span =
        kids.length === 0
          ? 1
          : Math.max(1, kids.reduce((sum, c) => sum + calcSpan(c.id), 0));
      leafSpan.set(gid, span);
      return span;
    }
    calcSpan(body.entityId);

    const existingRoot = existingGoalNode.get(body.entityId);
    const maxExistingX =
      boardNodes.length > 0
        ? Math.max(...boardNodes.map((n) => n.x + n.width))
        : -240;
    const baseOriginX = existingRoot ? existingRoot.x : Math.max(120, maxExistingX + 120);
    const baseOriginY = existingRoot ? existingRoot.y : 120;

    const NODE_W = 300;
    const NODE_H = 148;
    const X_GAP = 370;
    const Y_STEP = 190;

    const nodesToInsert: Array<typeof schema.canvasNodes.$inferInsert> = [];
    const edgesToInsert: Array<typeof schema.canvasEdges.$inferInsert> = [];
    const resolvedNodeId = new Map<string, string>();
    for (const [gid, n] of existingGoalNode.entries()) {
      resolvedNodeId.set(gid, n.id);
    }

    const walked = new Set<string>();
    function layoutSubtree(gid: string, depth: number, topRow: number) {
      if (walked.has(gid)) return;
      walked.add(gid);

      const span = leafSpan.get(gid) ?? 1;
      const centerRow = topRow + (span - 1) / 2;
      const x = baseOriginX + depth * X_GAP;
      const y = baseOriginY + Math.round(centerRow * Y_STEP);

      let nodeId = resolvedNodeId.get(gid);
      if (!nodeId) {
        nodeId = `nod_${nanoid(10)}`;
        resolvedNodeId.set(gid, nodeId);
        nodesToInsert.push({
          id: nodeId,
          boardId: body.boardId,
          projectId,
          nodeType: "goal",
          entityType: "goal",
          entityId: gid,
          x,
          y,
          width: NODE_W,
          height: NODE_H,
          zIndex: 10,
          style: {},
          data: {},
          createdById: user.id,
        });
      }

      const kids = childrenByParent.get(gid) ?? [];
      let cursorRow = topRow;
      for (const child of kids) {
        const childSpan = leafSpan.get(child.id) ?? 1;
        layoutSubtree(child.id, depth + 1, cursorRow);
        cursorRow += childSpan;

        const childNodeId = resolvedNodeId.get(child.id);
        if (childNodeId) {
          const key = `${nodeId}->${childNodeId}`;
          if (!existingEdgePairs.has(key)) {
            existingEdgePairs.add(key);
            edgesToInsert.push({
              id: `edg_${nanoid(10)}`,
              boardId: body.boardId,
              projectId,
              sourceNodeId: nodeId,
              targetNodeId: childNodeId,
              sourceHandle: "right",
              targetHandle: "left",
              edgeType: "bezier",
              lineStyle: "dashed",
              arrowEnd: true,
              arrowStart: false,
              color: "#6366f1",
              label: "Sub-goal",
              semanticType: "relates_to",
              dependencyType: null,
              mandatory: false,
              linkedRelId: null,
            });
          }
        }
      }
    }

    layoutSubtree(body.entityId, 0, 0);

    await db.transaction(async (tx) => {
      for (const n of nodesToInsert) {
        await tx.insert(schema.canvasNodes).values(n);
      }
      for (const e of edgesToInsert) {
        await tx.insert(schema.canvasEdges).values(e);
      }
    });

    const rootNodeId = resolvedNodeId.get(body.entityId)!;
    const rootNode =
      existingRoot ?? nodesToInsert.find((n) => n.id === rootNodeId) ?? { id: rootNodeId };

    if (nodesToInsert.length > 0 || edgesToInsert.length > 0) {
      broadcastProject(projectId, {
        type: "canvas_updated",
        projectId,
        boardId: body.boardId,
        actorId: user.id,
        payload: {
          placedNodeId: rootNodeId,
          addedNodesCount: nodesToInsert.length,
          addedEdgesCount: edgesToInsert.length,
        },
        timestamp: Date.now(),
      });
    }

    return NextResponse.json(
      {
        node: rootNode,
        alreadyExists: Boolean(existingRoot),
        addedNodesCount: nodesToInsert.length,
        addedEdgesCount: edgesToInsert.length,
      },
      { status: nodesToInsert.length > 0 ? 201 : 200 }
    );
  } catch (err) {
    return apiError(err);
  }
}
