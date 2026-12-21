import { NextResponse } from "next/server";
import { eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireUser();
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const workspaceId = url.searchParams.get("workspaceId")?.trim() || null;
    const projectId = url.searchParams.get("projectId")?.trim() || null;

    if (q.length < 1) {
      return NextResponse.json({ users: [] });
    }

    const db = await getDb();
    const pattern = `%${q}%`;

    const matchedUsers = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
        jobTitle: schema.users.jobTitle,
      })
      .from(schema.users)
      .where(
        or(
          ilike(schema.users.name, pattern),
          ilike(schema.users.email, pattern),
          ilike(schema.users.jobTitle, pattern)
        )
      )
      .limit(10);

    if (matchedUsers.length === 0) {
      return NextResponse.json({ users: [] });
    }

    const wsSet = new Set<string>();
    if (workspaceId) {
      const wsRows = await db
        .select({ userId: schema.workspaceMembers.userId })
        .from(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
      for (const r of wsRows) wsSet.add(r.userId);
    }

    const projSet = new Set<string>();
    if (projectId) {
      const pmRows = await db
        .select({ userId: schema.projectMembers.userId })
        .from(schema.projectMembers)
        .where(eq(schema.projectMembers.projectId, projectId));
      for (const r of pmRows) projSet.add(r.userId);
      const [proj] = await db
        .select({ ownerId: schema.projects.ownerId })
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
        .limit(1);
      if (proj) projSet.add(proj.ownerId);
    }

    return NextResponse.json({
      users: matchedUsers.map((u) => ({
        ...u,
        inWorkspace: workspaceId ? wsSet.has(u.id) : false,
        inProject: projectId ? projSet.has(u.id) : false,
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}
