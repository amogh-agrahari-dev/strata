import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { AuthShell } from "@/components/auth/auth-forms";
import { AcceptInviteClient } from "@/components/auth/accept-invite-client";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=/invite/${encodeURIComponent(token)}`);
  }

  return (
    <AuthShell
      title="Workspace invitation"
      subtitle={`Signed in as ${user.email}`}
    >
      <AcceptInviteClient token={token} />
    </AuthShell>
  );
}
