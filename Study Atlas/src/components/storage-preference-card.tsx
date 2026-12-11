"use client";

import { Cloud, Link2, RefreshCw, Unlink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export type StoragePayload = {
  preference: "google-drive";
  drive: { connected: false } | { connected: true; email: string | null; folderId: string; connectedAt: string };
};

export function StoragePreferenceCard({ initial }: { initial: StoragePayload }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function setPreference(provider: "google-drive") {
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

  function disconnectDrive() {
    if (!state.drive.connected) return;

    const confirmed = window.confirm(
      "Disconnect Google Drive from this Study Atlas account? Existing files in Drive will not be deleted.",
    );
    if (!confirmed) return;

    setMessage(null);
    startTransition(async () => {
      const response = await fetch("/api/storage/preference", { method: "DELETE" });
      const payload = (await response.json()) as StoragePayload & { error?: string };

      if (!response.ok) {
        setMessage(payload.error ?? "Google Drive could not be disconnected.");
        return;
      }

      setState(payload);
      setMessage("Google Drive disconnected. Existing Drive files were left untouched.");
      router.refresh();
    });
  }

  return (
    <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_18px_50px_var(--shadow-color)]">
      <div className="flex items-center gap-3">
        <Cloud className="h-5 w-5 text-[color:var(--accent)]" />
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">File storage</p>
          <h3 className="text-2xl font-semibold">Cloud file storage</h3>
        </div>
      </div>

      <div className="mt-5 grid gap-3">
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
        {state.drive.connected ? (
          <button
            type="button"
            onClick={disconnectDrive}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-600 transition hover:border-rose-500 disabled:opacity-60 dark:text-rose-200"
          >
            <Unlink className="h-4 w-4" />
            Disconnect Google Drive
          </button>
        ) : null}
      </div>
    </section>
  );
}
