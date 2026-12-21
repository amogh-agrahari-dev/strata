import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/domain/queries";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function SharedPage() {
  const user = await requireUser();
  const workspaceId = await getActiveWorkspaceId(user.id);
  const all = workspaceId ? await getAccessibleProjects(workspaceId, user.id) : [];
  const shared = all.filter((p) => p.ownerId !== user.id);

  return (
    <DashboardView
      mode="projects"
      title="Shared With Me"
      subtitle="Projects owned by teammates where you are invited to collaborate."
      projects={shared.map((p) => ({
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
      activities={[]}
      stats={{
        activeCount: shared.filter((p) => p.status === "active").length,
        completedCount: shared.filter((p) => p.status === "completed").length,
        overdueGoalsCount: shared.reduce((sum, p) => sum + p.overdueGoals, 0),
        upcomingDeadlinesCount: 0,
      }}
      workspaceId={workspaceId ?? ""}
    />
  );
}
