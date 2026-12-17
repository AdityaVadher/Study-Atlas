import Link from "next/link";
import { googleEnabled } from "@/lib/supabase";
import type { Metadata } from "next";
import { PlanSummary } from "@/components/plan-summary";
import { SlidersHorizontal, Target } from "lucide-react";
import { WorkspacePreferences } from "@/components/workspace-preferences";
import { NavOrderManager } from "@/components/app-nav";
import { SettingsTargetForm } from "@/components/settings-target-form";
import { StoragePreferenceCard } from "@/components/storage-preference-card";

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

export default async function AccountPage({searchParams}: {searchParams: Promise<{google?: string}>}) {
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
      signedOut={!user}
      title="Account access."
      description="Plan, focus, review and read in one personal study workspace."
      badge="Account"
    >
      <AccountAccess user={user} google={googleEnabled()} googleRetry={(await searchParams).google === "retry"}>
        {user && settings && storage && (
          <section id="settings" className="settings-page">
            <h2 className="headline">Settings</h2>
            <div className="settings-columns">
              <div className="grid min-w-0 content-start gap-4">
                <header>
                  <h3>On this device</h3>
                  <small>Appearance, pen settings and navigation save automatically in this browser.</small>
                </header>
                <Link className="tool justify-self-start" href="/?tour=1">Replay tutorial</Link>
                <WorkspacePreferences key={user.id} owner={user.id} />
                <details className="surface">
                  <summary className="flex items-center gap-2 font-semibold">
                    <SlidersHorizontal size={18}/> Navigation order
                  </summary>
                  <NavOrderManager />
                </details>
              </div>
              <div className="grid min-w-0 content-start gap-4">
                <header>
                  <h3>Your account</h3>
                  <small>Manage study goals, your revision schedule and file storage.</small>
                </header>
                <section id="targets" className="surface">
                  <h3><Target size={18}/>Study targets</h3>
                  <SettingsTargetForm owner={user.id} settings={settings} />
                </section>
                <PlanSummary settings={settings}/>
                <StoragePreferenceCard initial={storage} />
              </div>
            </div>
          </section>
        )}
      </AccountAccess>
    </AppShell>
  );
}
