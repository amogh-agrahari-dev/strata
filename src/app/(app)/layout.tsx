import { redirect } from "next/navigation";
import { getActiveWorkspaceId, getSessionUser } from "@/lib/auth/session";
import { getUserWorkspaces, getWorkspaceMembers } from "@/lib/domain/queries";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const workspaces = await getUserWorkspaces(user.id);
  const activeWorkspaceId =
    (await getActiveWorkspaceId(user.id)) ?? workspaces[0]?.id ?? "";
  const workspaceMembers = activeWorkspaceId
    ? await getWorkspaceMembers(activeWorkspaceId)
    : [];

  return (
    <AppShell
      user={user}
      workspaces={workspaces.map((w) => ({
        id: w.id,
        name: w.name,
        role: w.role,
        isPersonal: w.isPersonal,
      }))}
      activeWorkspaceId={activeWorkspaceId}
      workspaceMembers={workspaceMembers.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        avatarColor: m.avatarColor,
      }))}
    >
      {children}
    </AppShell>
  );
}
