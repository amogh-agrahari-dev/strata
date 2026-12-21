import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/domain/queries";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await requireUser();
  const workspaceId = await getActiveWorkspaceId(user.id);
  const projects = workspaceId ? await getAccessibleProjects(workspaceId, user.id) : [];

  return (
    <DashboardView
      mode="projects"
      title="Projects"
      subtitle="Browse, filter, and switch between Grid, List, and Kanban views."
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
      stats={{
        activeCount: projects.filter((p) => p.status === "active" || p.status === "planning").length,
        completedCount: projects.filter((p) => p.status === "completed").length,
      }}
      workspaceId={workspaceId ?? ""}
    />
  );
}
