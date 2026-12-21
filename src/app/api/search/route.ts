import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/domain/queries";
import { apiError } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const workspaceId =
      url.searchParams.get("workspaceId") || (await getActiveWorkspaceId(user.id));

    if (!workspaceId || q.length < 1) {
      return NextResponse.json({
        projects: [],
        goals: [],
        tasks: [],
        documents: [],
        comments: [],
        members: [],
      });
    }

    const db = await getDb();
    const accessible = await getAccessibleProjects(workspaceId, user.id);
    const projectIds = accessible.map((p) => p.id);
    const projectMap = new Map(accessible.map((p) => [p.id, p.name]));

    const projects = accessible
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 8)
      .map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        coverColor: p.coverColor,
        computedProgress: p.computedProgress,
      }));

    if (projectIds.length === 0) {
      return NextResponse.json({
        projects,
        goals: [],
        tasks: [],
        documents: [],
        comments: [],
        members: [],
      });
    }

    const [goalsAll, tasksAll, docsAll, commentsAll, membersAll] = await Promise.all([
      db.select().from(schema.goals).where(inArray(schema.goals.projectId, projectIds)),
      db.select().from(schema.tasks).where(inArray(schema.tasks.projectId, projectIds)),
      db.select().from(schema.documents).where(inArray(schema.documents.projectId, projectIds)),
      db.select().from(schema.comments).where(inArray(schema.comments.projectId, projectIds)),
      db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          email: schema.users.email,
          avatarColor: schema.users.avatarColor,
          jobTitle: schema.users.jobTitle,
          role: schema.workspaceMembers.role,
        })
        .from(schema.workspaceMembers)
        .innerJoin(schema.users, eq(schema.workspaceMembers.userId, schema.users.id))
        .where(eq(schema.workspaceMembers.workspaceId, workspaceId)),
    ]);

    return NextResponse.json({
      projects,
      goals: goalsAll
        .filter(
          (g) =>
            g.title.toLowerCase().includes(q) || g.description.toLowerCase().includes(q)
        )
        .slice(0, 8)
        .map((g) => ({
          id: g.id,
          projectId: g.projectId,
          projectName: projectMap.get(g.projectId) ?? "Project",
          title: g.title,
          status: g.status,
          computedProgress: g.computedProgress,
        })),
      tasks: tasksAll
        .filter(
          (t) =>
            t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
        )
        .slice(0, 8)
        .map((t) => ({
          id: t.id,
          projectId: t.projectId,
          projectName: projectMap.get(t.projectId) ?? "Project",
          title: t.title,
          status: t.status,
          priority: t.priority,
        })),
      documents: docsAll
        .filter(
          (d) =>
            d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)
        )
        .slice(0, 6)
        .map((d) => ({
          id: d.id,
          projectId: d.projectId,
          projectName: projectMap.get(d.projectId) ?? "Project",
          name: d.name,
          category: d.category,
        })),
      comments: commentsAll
        .filter((c) => c.content.toLowerCase().includes(q))
        .slice(0, 6)
        .map((c) => ({
          id: c.id,
          projectId: c.projectId,
          projectName: projectMap.get(c.projectId) ?? "Project",
          content: c.content.slice(0, 120),
        })),
      members: membersAll
        .filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q) ||
            m.jobTitle.toLowerCase().includes(q)
        )
        .slice(0, 6),
    });
  } catch (err) {
    return apiError(err);
  }
}
