import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import {
  assertNoGoalCycle,
  recomputeGoalDependencies,
} from "@/lib/domain/dependencies";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

const relSchema = z.object({
  sourceGoalId: z.string().min(1),
  targetGoalId: z.string().min(1),
  type: z
    .enum([
      "finish_to_start",
      "start_to_start",
      "finish_to_finish",
      "start_to_finish",
      "contributes_to",
      "relates_to",
    ])
    .default("finish_to_start"),
  mandatory: z.boolean().default(true),
  label: z.string().max(120).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = relSchema.parse(await req.json());

    if (
      ["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"].includes(
        body.type
      )
    ) {
      await assertNoGoalCycle(projectId, body.sourceGoalId, body.targetGoalId);
    }

    const db = await getDb();
    const [rel] = await db
      .insert(schema.goalRelationships)
      .values({
        id: `gr_${nanoid(10)}`,
        projectId,
        sourceGoalId: body.sourceGoalId,
        targetGoalId: body.targetGoalId,
        type: body.type,
        mandatory: body.mandatory,
        label: body.label ?? "",
      })
      .returning();

    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "goal_relationship" },
      timestamp: Date.now(),
    });

    return NextResponse.json({ relationship: rel }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const db = await getDb();
    await db
      .delete(schema.goalRelationships)
      .where(
        and(
          eq(schema.goalRelationships.id, id),
          eq(schema.goalRelationships.projectId, projectId)
        )
      );

    await recomputeGoalDependencies(projectId, project.workspaceId, user.id);

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "goal_relationship" },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
