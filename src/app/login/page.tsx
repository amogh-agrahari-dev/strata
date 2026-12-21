import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { AuthShell, LoginForm } from "@/components/auth/auth-forms";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  const params = await searchParams;
  if (user) redirect(params.next || "/");

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your Strata workspace to continue planning."
    >
      <LoginForm redirectTo={params.next || "/"} />
    </AuthShell>
  );
}
