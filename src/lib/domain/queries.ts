import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function getUserWorkspaces(userId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.workspaces.id,
      name: schema.workspaces.name,
      slug: schema.workspaces.slug,
      description: schema.workspaces.description,
      isPersonal: schema.workspaces.isPersonal,
      ownerId: schema.workspaces.ownerId,
      role: schema.workspaceMembers.role,
      weeklyCapacityHours: schema.workspaceMembers.weeklyCapacityHours,
      createdAt: schema.workspaces.createdAt,
    })
    .from(schema.workspaceMembers)
    .innerJoin(
      schema.workspaces,
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id)
    )
    .where(eq(schema.workspaceMembers.userId, userId))
    .orderBy(asc(schema.workspaces.createdAt));
}

export async function getWorkspaceMembers(workspaceId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      avatarColor: schema.users.avatarColor,
      avatarUrl: schema.users.avatarUrl,
      jobTitle: schema.users.jobTitle,
      role: schema.workspaceMembers.role,
      weeklyCapacityHours: schema.workspaceMembers.weeklyCapacityHours,
      joinedAt: schema.workspaceMembers.joinedAt,
    })
    .from(schema.workspaceMembers)
    .innerJoin(schema.users, eq(schema.workspaceMembers.userId, schema.users.id))
    .where(eq(schema.workspaceMembers.workspaceId, workspaceId))
    .orderBy(asc(schema.users.name));
}

export async function getAccessibleProjects(workspaceId: string, userId: string) {
  const db = await getDb();
  const [wsMember] = await db
    .select({ role: schema.workspaceMembers.role })
    .from(schema.workspaceMembers)
    .where(
      and(
        eq(schema.workspaceMembers.workspaceId, workspaceId),
        eq(schema.workspaceMembers.userId, userId)
      )
    )
    .limit(1);

  if (!wsMember) return [];

  const allProjects = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.workspaceId, workspaceId))
    .orderBy(desc(schema.projects.updatedAt));

  if (allProjects.length === 0) return [];

  const projectIds = allProjects.map((p) => p.id);
  const [memberships, allGoals, allTasks, allBoards, owners] = await Promise.all([
    db
      .select({
        projectId: schema.projectMembers.projectId,
        userId: schema.projectMembers.userId,
        role: schema.projectMembers.role,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
      })
      .from(schema.projectMembers)
      .innerJoin(schema.users, eq(schema.projectMembers.userId, schema.users.id))
      .where(inArray(schema.projectMembers.projectId, projectIds)),
    db
      .select({
        id: schema.goals.id,
        projectId: schema.goals.projectId,
        status: schema.goals.status,
        dueDate: schema.goals.dueDate,
      })
      .from(schema.goals)
      .where(inArray(schema.goals.projectId, projectIds)),
    db
      .select({
        id: schema.tasks.id,
        projectId: schema.tasks.projectId,
        status: schema.tasks.status,
        dueDate: schema.tasks.dueDate,
      })
      .from(schema.tasks)
      .where(inArray(schema.tasks.projectId, projectIds)),
    db
      .select({ id: schema.canvasBoards.id, projectId: schema.canvasBoards.projectId })
      .from(schema.canvasBoards)
      .where(inArray(schema.canvasBoards.projectId, projectIds)),
    db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
      })
      .from(schema.users)
      .where(
        inArray(
          schema.users.id,
          [...new Set(allProjects.map((p) => p.ownerId))]
        )
      ),
  ]);

  const ownerMap = new Map(owners.map((o) => [o.id, o]));
  const membersByProj = new Map<string, typeof memberships>();
  for (const m of memberships) {
    const list = membersByProj.get(m.projectId) ?? [];
    list.push(m);
    membersByProj.set(m.projectId, list);
  }

  const isWsAdmin = wsMember.role === "owner" || wsMember.role === "admin";
  const visibleProjects = allProjects.filter((p) => {
    if (isWsAdmin || p.ownerId === userId || p.visibility === "workspace") return true;
    return (membersByProj.get(p.id) ?? []).some((m) => m.userId === userId);
  });

  const now = new Date();

  return visibleProjects.map((p) => {
    const pGoals = allGoals.filter((g) => g.projectId === p.id);
    const pTasks = allTasks.filter((t) => t.projectId === p.id);
    const pBoards = allBoards.filter((b) => b.projectId === p.id);
    const overdueGoals = pGoals.filter(
      (g) => g.status !== "completed" && g.dueDate && g.dueDate < now
    ).length;

    return {
      ...p,
      owner: ownerMap.get(p.ownerId) ?? null,
      collaborators: membersByProj.get(p.id) ?? [],
      goalCount: pGoals.length,
      taskCount: pTasks.length,
      completedTaskCount: pTasks.filter((t) => t.status === "completed").length,
      boardCount: pBoards.length,
      overdueGoals,
    };
  });
}

export async function getProjectBundle(projectId: string) {
  const db = await getDb();
  const [
    [project],
    members,
    boards,
    goals,
    goalRelationships,
    tasks,
    checklists,
    taskDependencies,
    milestones,
    documents,
    allCanvasNodes,
  ] = await Promise.all([
    db.select().from(schema.projects).where(eq(schema.projects.id, projectId)).limit(1),
    db
      .select({
        userId: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
        jobTitle: schema.users.jobTitle,
        role: schema.workspaceMembers.role,
        weeklyCapacityHours: schema.workspaceMembers.weeklyCapacityHours,
      })
      .from(schema.projects)
      .innerJoin(
        schema.workspaceMembers,
        eq(schema.projects.workspaceId, schema.workspaceMembers.workspaceId)
      )
      .innerJoin(schema.users, eq(schema.workspaceMembers.userId, schema.users.id))
      .where(eq(schema.projects.id, projectId)),
    db
      .select()
      .from(schema.canvasBoards)
      .where(eq(schema.canvasBoards.projectId, projectId))
      .orderBy(asc(schema.canvasBoards.sortOrder), asc(schema.canvasBoards.createdAt)),
    db
      .select()
      .from(schema.goals)
      .where(eq(schema.goals.projectId, projectId))
      .orderBy(asc(schema.goals.sortOrder), asc(schema.goals.createdAt)),
    db
      .select()
      .from(schema.goalRelationships)
      .where(eq(schema.goalRelationships.projectId, projectId)),
    db
      .select()
      .from(schema.tasks)
      .where(eq(schema.tasks.projectId, projectId))
      .orderBy(asc(schema.tasks.sortOrder), asc(schema.tasks.createdAt)),
    db
      .select({
        id: schema.taskChecklists.id,
        taskId: schema.taskChecklists.taskId,
        title: schema.taskChecklists.title,
        completed: schema.taskChecklists.completed,
        sortOrder: schema.taskChecklists.sortOrder,
      })
      .from(schema.taskChecklists)
      .innerJoin(schema.tasks, eq(schema.taskChecklists.taskId, schema.tasks.id))
      .where(eq(schema.tasks.projectId, projectId))
      .orderBy(asc(schema.taskChecklists.sortOrder)),
    db
      .select()
      .from(schema.taskDependencies)
      .where(eq(schema.taskDependencies.projectId, projectId)),
    db
      .select()
      .from(schema.milestones)
      .where(eq(schema.milestones.projectId, projectId))
      .orderBy(asc(schema.milestones.targetDate)),
    db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.projectId, projectId))
      .orderBy(desc(schema.documents.createdAt)),
    db
      .select({
        id: schema.canvasNodes.id,
        boardId: schema.canvasNodes.boardId,
        entityType: schema.canvasNodes.entityType,
        entityId: schema.canvasNodes.entityId,
      })
      .from(schema.canvasNodes)
      .where(eq(schema.canvasNodes.projectId, projectId)),
  ]);

  if (!project) return null;

  return {
    project,
    members,
    boards,
    goals,
    goalRelationships,
    tasks,
    checklists,
    taskDependencies,
    milestones,
    documents,
    entityLocations: allCanvasNodes.filter((n) => n.entityType && n.entityId),
  };
}
