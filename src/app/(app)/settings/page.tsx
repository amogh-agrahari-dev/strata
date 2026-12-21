import { requireUser } from "@/lib/auth/session";
import { SettingsView } from "@/components/team/settings-view";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  return <SettingsView user={user} />;
}
