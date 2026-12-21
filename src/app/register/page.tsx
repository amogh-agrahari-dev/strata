import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { AuthShell, RegisterForm } from "@/components/auth/auth-forms";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  const params = await searchParams;
  if (user) redirect(params.next || "/");

  return (
    <AuthShell
      title="Create your workspace"
      subtitle="Start planning projects with nested goals and an interactive canvas."
    >
      <RegisterForm redirectTo={params.next || "/"} />
    </AuthShell>
  );
}
