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
  const state = initial;
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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

      setMessage("Google Drive disconnected. Existing Drive files were left untouched.");
      router.refresh();
    });
  }

  return (
    <section className="surface">
      <h2 className="flex items-center gap-2"><Cloud size={18}/>Google Drive</h2>
      <small>{state.drive.connected ? state.drive.email || "Connected" : "Connect Drive to store files in your account."}</small>
      {message && <p className="mt-2 text-sm" role="status">{message}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <a href="/api/storage/google/setup" className="tool">
          <Link2 size={15}/>{state.drive.connected ? "Reconnect" : "Connect Google Drive"}
        </a>
        <button type="button" onClick={() => router.refresh()} className="tool" aria-label="Refresh Drive status" title="Refresh Drive status">
          <RefreshCw size={16}/>
        </button>
        {state.drive.connected && <button type="button" onClick={disconnectDrive} disabled={isPending}
          className="tool text-rose-700 dark:text-rose-300">
          <Unlink size={15}/>Disconnect
        </button>}
      </div>
    </section>
  );
}
