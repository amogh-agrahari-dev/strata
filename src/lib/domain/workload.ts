import { eq, inArray } from "drizzle-orm";
import { addDays, isBefore, isAfter } from "date-fns";
import { getDb, schema } from "@/db";

export interface MemberWorkload {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  jobTitle: string;
  role: string;
  capacityHours: number; // Scaled to selected horizon (weekly or monthly)
  weeklyCapacityHours: number;
  estimatedHours: number;
  completedHours: number;
  unestimatedTaskCount: number;
  utilizationPercent: number;
  loadState: "overloaded" | "optimal" | "available";
  assignedProjectsCount: number;
  assignedGoalsCount: number;
  pendingTaskCount: number;
  inProgressTaskCount: number;
  completedTaskCount: number;
  overdueTaskCount: number;
  upcomingDeadlinesCount: number;
  tasks: Array<{
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    estimatedHours: number | null;
    isBlocked: boolean;
  }>;
}

export async function calculateWorkload(params: {
  workspaceId: string;
  projectId?: string | null;
  horizon?: "weekly" | "monthly";
}): Promise<{
  horizon: "weekly" | "monthly";
  members: MemberWorkload[];
  unassignedTasks: MemberWorkload["tasks"];
  summary: {
    totalEstimatedHours: number;
    totalCapacityHours: number;
    unestimatedTaskCount: number;
    overloadedCount: number;
    availableCount: number;
    averageUtilization: number;
  };
}> {
  const db = await getDb();
  const horizon = params.horizon === "monthly" ? "monthly" : "weekly";
  const capacityMultiplier = horizon === "monthly" ? 4 : 1;
  const now = new Date();
  const soon = addDays(now, horizon === "monthly" ? 30 : 7);

  const wsMembers = await db
    .select({
      userId: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      avatarColor: schema.users.avatarColor,
      jobTitle: schema.users.jobTitle,
      role: schema.workspaceMembers.role,
      weeklyCapacityHours: schema.workspaceMembers.weeklyCapacityHours,
    })
    .from(schema.workspaceMembers)
    .innerJoin(schema.users, eq(schema.workspaceMembers.userId, schema.users.id))
    .where(eq(schema.workspaceMembers.workspaceId, params.workspaceId));

  const wsProjects = await db
    .select({ id: schema.projects.id, name: schema.projects.name })
    .from(schema.projects)
    .where(eq(schema.projects.workspaceId, params.workspaceId));

  const projectMap = new Map(wsProjects.map((p) => [p.id, p.name]));
  const targetProjectIds = params.projectId
    ? wsProjects.filter((p) => p.id === params.projectId).map((p) => p.id)
    : wsProjects.map((p) => p.id);

  if (targetProjectIds.length === 0) {
    return {
      horizon,
      members: wsMembers.map((m) => ({
        ...m,
        capacityHours: m.weeklyCapacityHours * capacityMultiplier,
        estimatedHours: 0,
        completedHours: 0,
        unestimatedTaskCount: 0,
        utilizationPercent: 0,
        loadState: "available" as const,
        assignedProjectsCount: 0,
        assignedGoalsCount: 0,
        pendingTaskCount: 0,
        inProgressTaskCount: 0,
        completedTaskCount: 0,
        overdueTaskCount: 0,
        upcomingDeadlinesCount: 0,
        tasks: [],
      })),
      unassignedTasks: [],
      summary: {
        totalEstimatedHours: 0,
        totalCapacityHours: wsMembers.reduce(
          (sum, m) => sum + m.weeklyCapacityHours * capacityMultiplier,
          0
        ),
        unestimatedTaskCount: 0,
        overloadedCount: 0,
        availableCount: wsMembers.length,
        averageUtilization: 0,
      },
    };
  }

  const [allTasks, allGoals] = await Promise.all([
    db
      .select()
      .from(schema.tasks)
      .where(inArray(schema.tasks.projectId, targetProjectIds)),
    db
      .select()
      .from(schema.goals)
      .where(inArray(schema.goals.projectId, targetProjectIds)),
  ]);

  const unassignedTasks: MemberWorkload["tasks"] = [];
  const tasksByUser = new Map<string, typeof allTasks>();

  for (const t of allTasks) {
    if (!t.assigneeId) {
      if (t.status !== "completed") {
        unassignedTasks.push({
          id: t.id,
          projectId: t.projectId,
          projectName: projectMap.get(t.projectId) ?? "Project",
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          estimatedHours: t.estimatedHours,
          isBlocked: t.isBlocked,
        });
      }
      continue;
    }
    const list = tasksByUser.get(t.assigneeId) ?? [];
    list.push(t);
    tasksByUser.set(t.assigneeId, list);
  }

  const members: MemberWorkload[] = wsMembers.map((m) => {
    const userTasks = tasksByUser.get(m.userId) ?? [];
    const userGoals = allGoals.filter(
      (g) => g.ownerId === m.userId || g.collaboratorIds.includes(m.userId)
    );
    const activeTasks = userTasks.filter((t) => t.status !== "completed");
    const completedTasks = userTasks.filter((t) => t.status === "completed");

    const estimatedHours = activeTasks.reduce(
      (sum, t) => sum + (typeof t.estimatedHours === "number" ? t.estimatedHours : 0),
      0
    );
    const completedHours = completedTasks.reduce(
      (sum, t) => sum + (typeof t.estimatedHours === "number" ? t.estimatedHours : 0),
      0
    );
    const unestimatedTaskCount = activeTasks.filter(
      (t) => t.estimatedHours === null || t.estimatedHours === undefined || t.estimatedHours <= 0
    ).length;

    const capacityHours = Math.max(1, m.weeklyCapacityHours * capacityMultiplier);
    const utilizationPercent = Math.round((estimatedHours / capacityHours) * 100);
    const loadState: MemberWorkload["loadState"] =
      utilizationPercent > 100 ? "overloaded" : utilizationPercent < 60 ? "available" : "optimal";

    const projectSet = new Set([
      ...userTasks.map((t) => t.projectId),
      ...userGoals.map((g) => g.projectId),
    ]);

    return {
      ...m,
      capacityHours,
      estimatedHours: Math.round(estimatedHours * 10) / 10,
      completedHours: Math.round(completedHours * 10) / 10,
      unestimatedTaskCount,
      utilizationPercent,
      loadState,
      assignedProjectsCount: projectSet.size,
      assignedGoalsCount: userGoals.length,
      pendingTaskCount: userTasks.filter((t) => t.status === "backlog" || t.status === "todo").length,
      inProgressTaskCount: userTasks.filter(
        (t) => t.status === "in_progress" || t.status === "in_review"
      ).length,
      completedTaskCount: completedTasks.length,
      overdueTaskCount: activeTasks.filter(
        (t) => t.dueDate && isBefore(t.dueDate, now)
      ).length,
      upcomingDeadlinesCount: activeTasks.filter(
        (t) => t.dueDate && isAfter(t.dueDate, now) && isBefore(t.dueDate, soon)
      ).length,
      tasks: userTasks.map((t) => ({
        id: t.id,
        projectId: t.projectId,
        projectName: projectMap.get(t.projectId) ?? "Project",
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate ? t.dueDate.toISOString() : null,
        estimatedHours: t.estimatedHours,
        isBlocked: t.isBlocked,
      })),
    };
  });

  const totalEstimatedHours =
    Math.round(members.reduce((sum, m) => sum + m.estimatedHours, 0) * 10) / 10;
  const totalCapacityHours = members.reduce((sum, m) => sum + m.capacityHours, 0);
  const unestimatedTaskCount = members.reduce((sum, m) => sum + m.unestimatedTaskCount, 0);

  return {
    horizon,
    members: members.sort((a, b) => b.utilizationPercent - a.utilizationPercent),
    unassignedTasks,
    summary: {
      totalEstimatedHours,
      totalCapacityHours,
      unestimatedTaskCount,
      overloadedCount: members.filter((m) => m.loadState === "overloaded").length,
      availableCount: members.filter((m) => m.loadState === "available").length,
      averageUtilization:
        totalCapacityHours > 0 ? Math.round((totalEstimatedHours / totalCapacityHours) * 100) : 0,
    },
  };
}
