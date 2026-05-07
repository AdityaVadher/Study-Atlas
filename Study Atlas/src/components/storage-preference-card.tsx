"use client";

import { Cloud, HardDrive, Link2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type StoragePayload = {
  preference: "local" | "google-drive";
  drive: { connected: false } | { connected: true; email: string | null; folderId: string; connectedAt: string };
};

export function StoragePreferenceCard({ initial }: { initial: StoragePayload }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function setPreference(provider: "local" | "google-drive") {
    setMessage(null);
    startTransition(async () => {
      const response = await fetch("/api/storage/preference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const payload = (await response.json()) as StoragePayload & { error?: string };

      if (!response.ok) {
        setMessage(payload.error ?? "Storage preference could not be saved.");
        return;
      }

      setState(payload);
      router.refresh();
    });
  }

  return (
    <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_18px_50px_var(--shadow-color)]">
      <div className="flex items-center gap-3">
        <HardDrive className="h-5 w-5 text-[color:var(--accent)]" />
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">File storage</p>
          <h3 className="text-2xl font-semibold">Choose where files save</h3>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setPreference("local")}
          disabled={isPending}
          className={`rounded-xl border px-4 py-4 text-left transition ${state.preference === "local" ? "border-[color:var(--accent)] bg-[color:var(--accent-soft)]" : "border-[color:var(--border-soft)] bg-[color:var(--panel)]"}`}
        >
          <HardDrive className="h-5 w-5 text-[color:var(--accent)]" />
          <span className="mt-3 block text-sm font-bold">Local server</span>
          <span className="mt-1 block text-xs leading-5 text-[color:var(--muted)]">Store uploads on this machine.</span>
        </button>

        <button
          type="button"
          onClick={() => setPreference("google-drive")}
          disabled={isPending || !state.drive.connected}
          className={`rounded-xl border px-4 py-4 text-left transition disabled:opacity-55 ${state.preference === "google-drive" ? "border-[color:var(--accent)] bg-[color:var(--accent-soft)]" : "border-[color:var(--border-soft)] bg-[color:var(--panel)]"}`}
        >
          <Cloud className="h-5 w-5 text-[color:var(--accent)]" />
          <span className="mt-3 block text-sm font-bold">My Google Drive</span>
          <span className="mt-1 block text-xs leading-5 text-[color:var(--muted)]">
            {state.drive.connected ? `Connected${state.drive.email ? `: ${state.drive.email}` : ""}` : "Connect Drive before using this."}
          </span>
        </button>
      </div>

      {message ? <p className="mt-4 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">{message}</p> : null}

      <div className="mt-5 flex flex-wrap gap-3">
        <a href="/api/storage/google/setup" className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold transition hover:border-[color:var(--accent)]">
          <Link2 className="h-4 w-4" />
          {state.drive.connected ? "Reconnect Google Drive" : "Connect Google Drive"}
        </a>
        <button type="button" onClick={() => router.refresh()} className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold transition hover:border-[color:var(--accent)]">
          <RefreshCw className="h-4 w-4" />
          Refresh status
        </button>
      </div>
    </section>
  );
}
