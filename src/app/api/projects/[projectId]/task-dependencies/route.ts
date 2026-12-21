import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import {
  assertNoTaskCycle,
  recomputeTaskDependencies,
} from "@/lib/domain/dependencies";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

const depSchema = z.object({
  predecessorTaskId: z.string().min(1),
  successorTaskId: z.string().min(1),
  type: z
    .enum(["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"])
    .default("finish_to_start"),
  mandatory: z.boolean().default(true),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = depSchema.parse(await req.json());

    await assertNoTaskCycle(projectId, body.predecessorTaskId, body.successorTaskId);

    const db = await getDb();
    const [dependency] = await db
      .insert(schema.taskDependencies)
      .values({
        id: `td_${nanoid(10)}`,
        projectId,
        predecessorTaskId: body.predecessorTaskId,
        successorTaskId: body.successorTaskId,
        type: body.type,
        mandatory: body.mandatory,
      })
      .returning();

    await recomputeTaskDependencies(projectId, project.workspaceId, user.id);

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "task_dependency" },
      timestamp: Date.now(),
    });

    return NextResponse.json({ dependency }, { status: 201 });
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
      .delete(schema.taskDependencies)
      .where(
        and(
          eq(schema.taskDependencies.id, id),
          eq(schema.taskDependencies.projectId, projectId)
        )
      );

    await recomputeTaskDependencies(projectId, project.workspaceId, user.id);

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "task_dependency" },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
