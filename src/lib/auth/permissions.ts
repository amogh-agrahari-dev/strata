import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import { ForbiddenError, NotFoundError } from "./session";

export const ROLE_RANK: Record<Role, number> = {
  owner: 5,
  admin: 4,
  project_manager: 3,
  member: 2,
  viewer: 1,
};

export function hasMinRole(userRole: Role, minRole: Role): boolean {
  return (ROLE_RANK[userRole] ?? 0) >= (ROLE_RANK[minRole] ?? 99);
}

export async function requireWorkspaceAccess(
  userId: string,
  workspaceId: string,
  minRole: Role = "viewer"
): Promise<{ role: Role; workspace: typeof schema.workspaces.$inferSelect }> {
  const db = await getDb();
  const rows = await db
    .select({
      role: schema.workspaceMembers.role,
      workspace: schema.workspaces,
    })
    .from(schema.workspaceMembers)
    .innerJoin(
      schema.workspaces,
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id)
    )
    .where(
      and(
        eq(schema.workspaceMembers.workspaceId, workspaceId),
        eq(schema.workspaceMembers.userId, userId)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) throw new ForbiddenError("You are not a member of this workspace");
  if (!hasMinRole(row.role, minRole)) {
    throw new ForbiddenError(`Requires ${minRole.replace("_", " ")} role or higher`);
  }
  return row;
}

export async function requireProjectAccess(
  userId: string,
  projectId: string,
  minRole: Role = "viewer"
): Promise<{
  role: Role;
  project: typeof schema.projects.$inferSelect;
  workspaceRole: Role | null;
}> {
  const db = await getDb();
  const [project] = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .limit(1);

  if (!project) throw new NotFoundError("Project not found");

  const [projMember] = await db
    .select({ role: schema.projectMembers.role })
    .from(schema.projectMembers)
    .where(
      and(
        eq(schema.projectMembers.projectId, projectId),
        eq(schema.projectMembers.userId, userId)
      )
    )
    .limit(1);

  const [wsMember] = await db
    .select({ role: schema.workspaceMembers.role })
    .from(schema.workspaceMembers)
    .where(
      and(
        eq(schema.workspaceMembers.workspaceId, project.workspaceId),
        eq(schema.workspaceMembers.userId, userId)
      )
    )
    .limit(1);

  let effectiveRole: Role | null = null;
  if (project.ownerId === userId) {
    effectiveRole = "owner";
  } else if (wsMember && (wsMember.role === "owner" || wsMember.role === "admin")) {
    effectiveRole = wsMember.role;
  } else if (projMember) {
    effectiveRole = projMember.role;
  } else if (wsMember && project.visibility === "workspace") {
    effectiveRole = wsMember.role;
  }

  if (!effectiveRole) {
    throw new ForbiddenError("You do not have access to this project");
  }
  if (!hasMinRole(effectiveRole, minRole)) {
    throw new ForbiddenError(`Requires ${minRole.replace("_", " ")} access or higher`);
  }

  return {
    role: effectiveRole,
    project,
    workspaceRole: wsMember?.role ?? null,
  };
}

export function canEditProject(role: Role): boolean {
  return hasMinRole(role, "member");
}

export function canManageProject(role: Role): boolean {
  return hasMinRole(role, "project_manager");
}

export function canAdminWorkspace(role: Role): boolean {
  return hasMinRole(role, "admin");
}
