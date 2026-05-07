import { AccountAccess } from "@/components/account-access";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getCurrentAccountUser();

  return (
    <AppShell
      title="Account access."
      description="Sign in or create a local Study Atlas account for session-backed personalization."
      badge="Account"
    >
      <AccountAccess user={user} />
    </AppShell>
  );
}
