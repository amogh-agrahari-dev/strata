import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/domain/queries";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await requireUser();
    const workspaceId = await getActiveWorkspaceId(user.id);
    if (!workspaceId) return NextResponse.json({ tasks: [] });

    const projects = await getAccessibleProjects(workspaceId, user.id);
    if (projects.length === 0) return NextResponse.json({ tasks: [] });

    const projectIds = projects.map((p) => p.id);
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const db = await getDb();

    const [tasks, goals] = await Promise.all([
      db.select().from(schema.tasks).where(eq(schema.tasks.assigneeId, user.id)),
      db.select().from(schema.goals).where(inArray(schema.goals.projectId, projectIds)),
    ]);
    const goalMap = new Map(goals.map((g) => [g.id, g.title]));

    const myTasks = tasks
      .filter((t) => projectMap.has(t.projectId))
      .map((t) => ({
        ...t,
        projectName: projectMap.get(t.projectId)?.name ?? "Project",
        projectColor: projectMap.get(t.projectId)?.coverColor ?? "#4f46e5",
        goalTitle: t.goalId ? (goalMap.get(t.goalId) ?? null) : null,
      }));

    return NextResponse.json({ tasks: myTasks });
  } catch (err) {
    return apiError(err);
  }
}
