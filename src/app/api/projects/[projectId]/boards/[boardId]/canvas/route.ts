import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string; boardId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const [board] = await db
      .select()
      .from(schema.canvasBoards)
      .where(
        and(
          eq(schema.canvasBoards.id, boardId),
          eq(schema.canvasBoards.projectId, projectId)
        )
      )
      .limit(1);

    if (!board) return NextResponse.json({ error: "Board not found" }, { status: 404 });

    const [frames, nodes, edges, goals, tasks, milestones, documents] = await Promise.all([
      db.select().from(schema.canvasFrames).where(eq(schema.canvasFrames.boardId, boardId)),
      db.select().from(schema.canvasNodes).where(eq(schema.canvasNodes.boardId, boardId)),
      db.select().from(schema.canvasEdges).where(eq(schema.canvasEdges.boardId, boardId)),
      db.select().from(schema.goals).where(eq(schema.goals.projectId, projectId)),
      db.select().from(schema.tasks).where(eq(schema.tasks.projectId, projectId)),
      db.select().from(schema.milestones).where(eq(schema.milestones.projectId, projectId)),
      db.select().from(schema.documents).where(eq(schema.documents.projectId, projectId)),
    ]);

    return NextResponse.json({
      board,
      frames,
      nodes,
      edges,
      entities: {
        goals,
        tasks,
        milestones,
        documents,
      },
    });
  } catch (err) {
    return apiError(err);
  }
}

const frameInput = z.object({
  id: z.string().min(1),
  title: z.string().max(120).default("Section"),
  color: z.string().max(30).default("#6366f1"),
  x: z.number(),
  y: z.number(),
  width: z.number().min(120),
  height: z.number().min(80),
  collapsed: z.boolean().default(false),
  zIndex: z.number().int().default(0),
});

const nodeInput = z.object({
  id: z.string().min(1),
  frameId: z.string().nullable().optional(),
  nodeType: z.enum([
    "goal",
    "task",
    "note",
    "decision",
    "document",
    "milestone",
    "diagram",
    "resource",
  ]),
  entityType: z.enum(["goal", "task", "milestone", "document"]).nullable().optional(),
  entityId: z.string().nullable().optional(),
  x: z.number(),
  y: z.number(),
  width: z.number().min(80).default(280),
  height: z.number().min(50).default(140),
  zIndex: z.number().int().default(10),
  style: z.record(z.string(), z.unknown()).default({}),
  data: z.record(z.string(), z.unknown()).default({}),
});

const edgeInput = z.object({
  id: z.string().min(1),
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
  edgeType: z.enum(["straight", "bezier", "smoothstep"]).default("smoothstep"),
  lineStyle: z.enum(["solid", "dashed", "dotted"]).default("solid"),
  arrowEnd: z.boolean().default(true),
  arrowStart: z.boolean().default(false),
  color: z.string().max(30).default("#64748b"),
  label: z.string().max(120).nullable().optional(),
  semanticType: z
    .enum([
      "depends_on",
      "contributes_to",
      "marks_completion",
      "resource_for",
      "blocks",
      "relates_to",
      "flow",
    ])
    .default("depends_on"),
  dependencyType: z
    .enum(["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"])
    .nullable()
    .optional(),
  mandatory: z.boolean().default(true),
  linkedRelId: z.string().nullable().optional(),
});

const saveCanvasSchema = z.object({
  clientId: z.string().optional(),
  viewport: z
    .object({
      x: z.number(),
      y: z.number(),
      zoom: z.number().min(0.1).max(4),
    })
    .optional(),
  frames: z.array(frameInput),
  nodes: z.array(nodeInput),
  edges: z.array(edgeInput),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ projectId: string; boardId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, boardId } = await context.params;
    await requireProjectAccess(user.id, projectId, "member");
    const body = saveCanvasSchema.parse(await req.json());
    const db = await getDb();

    const newVersion = await db.transaction(async (tx) => {
      const [board] = await tx
        .select()
        .from(schema.canvasBoards)
        .where(
          and(
            eq(schema.canvasBoards.id, boardId),
            eq(schema.canvasBoards.projectId, projectId)
          )
        )
        .limit(1);

      if (!board) throw new Error("Board not found");

      await tx.delete(schema.canvasEdges).where(eq(schema.canvasEdges.boardId, boardId));
      await tx.delete(schema.canvasNodes).where(eq(schema.canvasNodes.boardId, boardId));
      await tx.delete(schema.canvasFrames).where(eq(schema.canvasFrames.boardId, boardId));

      const frameIds = new Set<string>();
      for (const f of body.frames) {
        frameIds.add(f.id);
        await tx.insert(schema.canvasFrames).values({
          id: f.id,
          boardId,
          projectId,
          title: f.title,
          color: f.color,
          x: f.x,
          y: f.y,
          width: f.width,
          height: f.height,
          collapsed: f.collapsed,
          zIndex: f.zIndex,
          updatedAt: new Date(),
        });
      }

      const nodeIds = new Set<string>();
      for (const n of body.nodes) {
        nodeIds.add(n.id);
        await tx.insert(schema.canvasNodes).values({
          id: n.id,
          boardId,
          projectId,
          frameId: n.frameId && frameIds.has(n.frameId) ? n.frameId : null,
          nodeType: n.nodeType,
          entityType: n.entityType ?? null,
          entityId: n.entityId ?? null,
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          zIndex: n.zIndex,
          style: n.style,
          data: n.data,
          createdById: user.id,
          updatedAt: new Date(),
        });
      }

      for (const e of body.edges) {
        if (!nodeIds.has(e.sourceNodeId) || !nodeIds.has(e.targetNodeId)) continue;
        await tx.insert(schema.canvasEdges).values({
          id: e.id,
          boardId,
          projectId,
          sourceNodeId: e.sourceNodeId,
          targetNodeId: e.targetNodeId,
          sourceHandle: e.sourceHandle ?? null,
          targetHandle: e.targetHandle ?? null,
          edgeType: e.edgeType,
          lineStyle: e.lineStyle,
          arrowEnd: e.arrowEnd,
          arrowStart: e.arrowStart,
          color: e.color,
          label: e.label ?? "",
          semanticType: e.semanticType,
          dependencyType: e.dependencyType ?? null,
          mandatory: e.mandatory,
          linkedRelId: e.linkedRelId ?? null,
          updatedAt: new Date(),
        });
      }

      const nextVersion = board.version + 1;
      await tx
        .update(schema.canvasBoards)
        .set({
          version: nextVersion,
          ...(body.viewport
            ? {
                viewportX: body.viewport.x,
                viewportY: body.viewport.y,
                viewportZoom: body.viewport.zoom,
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.canvasBoards.id, boardId));

      return nextVersion;
    });

    broadcastProject(projectId, {
      type: "canvas_updated",
      projectId,
      boardId,
      actorId: user.id,
      clientId: body.clientId,
      version: newVersion,
      payload: { frames: body.frames, nodes: body.nodes, edges: body.edges },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true, version: newVersion });
  } catch (err) {
    return apiError(err);
  }
}
