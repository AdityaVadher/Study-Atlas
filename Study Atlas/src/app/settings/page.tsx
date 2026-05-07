import type { Metadata } from "next";
import { Palette, SlidersHorizontal, Sparkles } from "lucide-react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { NavOrderManager } from "@/components/app-nav";
import { SettingsTargetForm } from "@/components/settings-target-form";
import { StoragePreferenceCard } from "@/components/storage-preference-card";
import { getCurrentAccountUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage private Study Atlas preferences, provider settings, storage, and workspace configuration.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SettingsPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const [{ getUserDriveConnection, getUserStoragePreference }, { getSettingsDataForUser }] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/materials"),
  ]);
  const settings = await getSettingsDataForUser(user.id);
  const driveConnection = getUserDriveConnection(user.id);
  const storage = {
    preference: getUserStoragePreference(user.id),
    drive: driveConnection
      ? {
          connected: true as const,
          email: driveConnection.connected_email,
          folderId: driveConnection.folder_id,
          connectedAt: driveConnection.connected_at,
        }
      : { connected: false as const },
  };

  return (
    <AppShell
      title="Settings."
      description="Tune the study workspace around how you actually revise."
      badge="Customise"
    >
      <section className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="mb-4 flex items-center gap-3">
            <SlidersHorizontal className="h-5 w-5 text-[color:var(--accent)]" />
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                Navigation priority
              </p>
              <h3 className="text-2xl font-semibold">Arrange your side panel</h3>
            </div>
          </div>
          <p className="mb-4 text-sm leading-6 text-[color:var(--muted)]">
            Move the tabs you use most often to the top. The order is saved in this browser and updates the main side panel instantly.
          </p>
          <NavOrderManager />
        </div>

        <div className="grid gap-5">
          <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_18px_50px_var(--shadow-color)]">
            <div className="flex items-center gap-3">
              <Palette className="h-5 w-5 text-[color:var(--accent)]" />
              <div>
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                  Appearance
                </p>
                <h3 className="text-2xl font-semibold">Workspace feel</h3>
              </div>
            </div>
            <div className="mt-4 grid gap-3">
              {["Clean light", "Deep black", "Compact cards"].map((item) => (
                <div key={item} className="flex items-center justify-between rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3">
                  <span className="text-sm font-semibold">{item}</span>
                  <span className="rounded-full bg-[color:var(--accent-soft)] px-3 py-1 text-[0.68rem] font-bold text-[color:var(--accent)]">
                    Ready
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm leading-6 text-[color:var(--muted)]">
              Theme switching already lives in the side panel. These presets give us a clean place to add deeper color and density controls next.
            </p>
          </section>

          <StoragePreferenceCard initial={storage} />

          <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_18px_50px_var(--shadow-color)]">
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-[color:var(--accent)]" />
              <div>
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                  Study defaults
                </p>
                <h3 className="text-2xl font-semibold">Personal targets</h3>
              </div>
            </div>
            <SettingsTargetForm settings={settings} />
          </section>
        </div>
      </section>
    </AppShell>
  );
}
