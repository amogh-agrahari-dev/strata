import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { getProjectBundle } from "@/lib/domain/queries";
import { ProjectProvider } from "@/components/project/project-context";
import { ProjectShell } from "@/components/project/project-shell";

export const dynamic = "force-dynamic";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  const user = await requireUser();
  const { projectId } = await params;

  let role = "viewer";
  try {
    const access = await requireProjectAccess(user.id, projectId, "viewer");
    role = access.role;
  } catch {
    notFound();
  }

  const bundle = await getProjectBundle(projectId);
  if (!bundle) notFound();

  const serialized = {
    project: {
      ...bundle.project,
      startDate: bundle.project.startDate ? bundle.project.startDate.toISOString() : null,
      targetDate: bundle.project.targetDate ? bundle.project.targetDate.toISOString() : null,
    },
    myRole: role,
    members: bundle.members,
    boards: bundle.boards.map((b) => ({
      id: b.id,
      projectId: b.projectId,
      name: b.name,
      description: b.description,
      icon: b.icon,
      isDefault: b.isDefault,
      viewportX: b.viewportX,
      viewportY: b.viewportY,
      viewportZoom: b.viewportZoom,
      sortOrder: b.sortOrder,
      version: b.version,
    })),
    goals: bundle.goals.map((g) => ({
      ...g,
      startDate: g.startDate ? g.startDate.toISOString() : null,
      dueDate: g.dueDate ? g.dueDate.toISOString() : null,
    })),
    goalRelationships: bundle.goalRelationships.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      sourceGoalId: r.sourceGoalId,
      targetGoalId: r.targetGoalId,
      type: r.type,
      mandatory: r.mandatory,
      label: r.label,
    })),
    tasks: bundle.tasks.map((t) => ({
      ...t,
      startDate: t.startDate ? t.startDate.toISOString() : null,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    })),
    checklists: bundle.checklists,
    taskDependencies: bundle.taskDependencies.map((d) => ({
      id: d.id,
      projectId: d.projectId,
      predecessorTaskId: d.predecessorTaskId,
      successorTaskId: d.successorTaskId,
      type: d.type,
      mandatory: d.mandatory,
    })),
    milestones: bundle.milestones.map((m) => ({
      ...m,
      targetDate: m.targetDate ? m.targetDate.toISOString() : null,
      completedAt: m.completedAt ? m.completedAt.toISOString() : null,
    })),
    documents: bundle.documents.map((d) => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
    })),
    entityLocations: bundle.entityLocations,
  };

  return (
    <ProjectProvider initialData={serialized}>
      <ProjectShell>{children}</ProjectShell>
    </ProjectProvider>
  );
}
