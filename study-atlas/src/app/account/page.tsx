import type { Metadata } from "next";

import { AccountAccess } from "@/components/account-access";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";
import { absoluteUrl } from "@/lib/site";
import {
  getSupabaseUserDriveConnection,
  getSupabaseUserStoragePreference,
} from "@/lib/supabase-storage";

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
  const { getCachedSettingsDataForUser } = await import("@/lib/materials");
  const [settings, driveConnection, preference] = user
    ? await Promise.all([
        timed("page.account.settings", () => getCachedSettingsDataForUser(user.id)),
        timed("page.account.driveConnection", () => getSupabaseUserDriveConnection(user.id)),
        timed("page.account.storagePreference", () => getSupabaseUserStoragePreference(user.id)),
      ])
    : [null, null, null];
  const storage = user
    ? {
        preference: preference ?? "google-drive",
        drive: driveConnection
          ? {
              connected: true as const,
              email: driveConnection.email,
              folderId: driveConnection.folderId,
              connectedAt: driveConnection.connectedAt,
            }
          : { connected: false as const },
      }
    : null;

  return (
    <AppShell
      title="Account access."
      description="Sign in or create a local Study Atlas account for session-backed personalization."
      badge="Account"
    >
      <AccountAccess user={user} settings={settings} storage={storage} />
    </AppShell>
  );
}
