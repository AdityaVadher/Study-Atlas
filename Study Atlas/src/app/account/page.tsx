import { LockKeyhole, UserPlus } from "lucide-react";

import { AppShell } from "@/components/app-shell";

export default function AccountPage() {
  return (
    <AppShell
      title="Account access."
      description="Sign in or create a local Study OS account shell for future sync and personalization."
      badge="Account"
    >
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="flex items-center gap-3">
            <LockKeyhole className="h-5 w-5 text-[color:var(--accent)]" />
            <h3 className="text-2xl font-semibold">Sign in</h3>
          </div>
          <div className="mt-5 grid gap-3">
            <input
              type="email"
              placeholder="Email"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <input
              type="password"
              placeholder="Password"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <button className="rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white">
              Sign in
            </button>
          </div>
          <p className="mt-4 text-sm leading-6 text-[color:var(--muted)]">
            Authentication is scaffolded visually for now. We can connect it to a real provider later when you decide where user data should live.
          </p>
        </div>

        <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="flex items-center gap-3">
            <UserPlus className="h-5 w-5 text-[color:var(--accent)]" />
            <h3 className="text-2xl font-semibold">Create account</h3>
          </div>
          <div className="mt-5 grid gap-3">
            <input
              placeholder="Name"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <input
              type="email"
              placeholder="Email"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <input
              type="password"
              placeholder="Password"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <button className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold">
              Create account
            </button>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
