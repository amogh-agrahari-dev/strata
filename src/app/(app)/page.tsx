import { desc, eq, inArray } from "drizzle-orm";
import { addDays, isBefore, isAfter } from "date-fns";
import { getDb, schema } from "@/db";
import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/domain/queries";
import {
  DashboardView,
  type AttentionItem,
} from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const workspaceId = await getActiveWorkspaceId(user.id);
  if (!workspaceId) {
    return (
      <DashboardView
        mode="dashboard"
        userName={user.name}
        projects={[]}
        attentionItems={[]}
        activities={[]}
        stats={{
          activeCount: 0,
          completedCount: 0,
          overdueCount: 0,
          blockedCount: 0,
          dueSoonCount: 0,
        }}
        workspaceId=""
      />
    );
  }

  const projects = await getAccessibleProjects(workspaceId, user.id);
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const db = await getDb();
  const projectIds = projects.map((p) => p.id);
  const now = new Date();
  const nextWeek = addDays(now, 7);

  const [activities, allGoals, allTasks] = await Promise.all([
    db
      .select({
        id: schema.activityLogs.id,
        action: schema.activityLogs.action,
        entityType: schema.activityLogs.entityType,
        entityTitle: schema.activityLogs.entityTitle,
        projectId: schema.activityLogs.projectId,
        createdAt: schema.activityLogs.createdAt,
        actorName: schema.users.name,
        actorColor: schema.users.avatarColor,
      })
      .from(schema.activityLogs)
      .leftJoin(schema.users, eq(schema.activityLogs.actorId, schema.users.id))
      .where(eq(schema.activityLogs.workspaceId, workspaceId))
      .orderBy(desc(schema.activityLogs.createdAt))
      .limit(24),
    projectIds.length > 0
      ? db.select().from(schema.goals).where(inArray(schema.goals.projectId, projectIds))
      : Promise.resolve([]),
    projectIds.length > 0
      ? db.select().from(schema.tasks).where(inArray(schema.tasks.projectId, projectIds))
      : Promise.resolve([]),
  ]);

  const attentionItems: AttentionItem[] = [];

  for (const g of allGoals) {
    if (g.status === "completed") continue;
    const proj = projectMap.get(g.projectId);
    const overdue = Boolean(g.dueDate && isBefore(g.dueDate, now));
    const dueSoon = Boolean(
      g.dueDate && isAfter(g.dueDate, now) && isBefore(g.dueDate, nextWeek)
    );
    if (overdue || g.isBlocked || dueSoon) {
      attentionItems.push({
        id: g.id,
        kind: "goal",
        category: g.isBlocked ? "blocked" : overdue ? "overdue" : "due_soon",
        title: g.title,
        reason: g.isBlocked ? g.blockedReason : null,
        projectId: g.projectId,
        projectName: proj?.name ?? "Project",
        projectColor: proj?.coverColor ?? "#3650E0",
        status: g.status,
        priority: g.priority,
        dueDate: g.dueDate ? g.dueDate.toISOString() : null,
        href: `/projects/${g.projectId}/goals?goalId=${g.id}`,
      });
    }
  }

  for (const t of allTasks) {
    if (t.status === "completed") continue;
    const proj = projectMap.get(t.projectId);
    const overdue = Boolean(t.dueDate && isBefore(t.dueDate, now));
    const dueSoon = Boolean(
      t.dueDate && isAfter(t.dueDate, now) && isBefore(t.dueDate, nextWeek)
    );
    const unassigned = !t.assigneeId;

    if (t.isBlocked || overdue || dueSoon || unassigned) {
      attentionItems.push({
        id: t.id,
        kind: "task",
        category: t.isBlocked
          ? "blocked"
          : overdue
            ? "overdue"
            : dueSoon
              ? "due_soon"
              : "unassigned",
        title: t.title,
        reason: t.isBlocked ? t.blockedReason : null,
        projectId: t.projectId,
        projectName: proj?.name ?? "Project",
        projectColor: proj?.coverColor ?? "#3650E0",
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate ? t.dueDate.toISOString() : null,
        href: `/projects/${t.projectId}/tasks?taskId=${t.id}`,
      });
    }
  }

  const order = { overdue: 0, blocked: 1, due_soon: 2, unassigned: 3 };
  attentionItems.sort((a, b) => order[a.category] - order[b.category]);

  return (
    <DashboardView
      mode="dashboard"
      userName={user.name}
      projects={projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        coverColor: p.coverColor,
        status: p.status,
        priority: p.priority,
        category: p.category,
        computedProgress: p.computedProgress,
        targetDate: p.targetDate ? p.targetDate.toISOString() : null,
        updatedAt: p.updatedAt.toISOString(),
        goalCount: p.goalCount,
        taskCount: p.taskCount,
        completedTaskCount: p.completedTaskCount,
        boardCount: p.boardCount,
        overdueGoals: p.overdueGoals,
        owner: p.owner
          ? { id: p.owner.id, name: p.owner.name, avatarColor: p.owner.avatarColor }
          : null,
        collaborators: p.collaborators.map((c) => ({
          userId: c.userId,
          name: c.name,
          avatarColor: c.avatarColor,
        })),
      }))}
      attentionItems={attentionItems}
      activities={activities.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      }))}
      stats={{
        activeCount: projects.filter((p) => p.status === "active" || p.status === "planning").length,
        completedCount: projects.filter((p) => p.status === "completed").length,
        overdueCount: attentionItems.filter((i) => i.category === "overdue").length,
        blockedCount: attentionItems.filter((i) => i.category === "blocked").length,
        dueSoonCount: attentionItems.filter((i) => i.category === "due_soon").length,
      }}
      workspaceId={workspaceId}
    />
  );
}
