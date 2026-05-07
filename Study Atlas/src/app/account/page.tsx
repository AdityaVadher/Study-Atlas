import type { Metadata } from "next";

import { AccountAccess } from "@/components/account-access";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account Access",
  description: "Sign in to Study Atlas or create a verified account for your personal study workspace.",
  alternates: {
    canonical: absoluteUrl("/account"),
  },
};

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
