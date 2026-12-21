import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { getUserWorkspaces, getWorkspaceMembers } from "@/lib/domain/queries";
import { TeamView } from "@/components/team/team-view";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const user = await requireUser();
  const workspaces = await getUserWorkspaces(user.id);
  const workspaceId = (await getActiveWorkspaceId(user.id)) ?? workspaces[0]?.id ?? "";
  const activeWs = workspaces.find((w) => w.id === workspaceId);
  const members = workspaceId ? await getWorkspaceMembers(workspaceId) : [];

  return (
    <TeamView
      workspaceId={workspaceId}
      myRole={activeWs?.role ?? "member"}
      initialMembers={members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        avatarColor: m.avatarColor,
        jobTitle: m.jobTitle,
        role: m.role,
        weeklyCapacityHours: m.weeklyCapacityHours,
      }))}
    />
  );
}
