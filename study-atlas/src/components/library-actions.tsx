"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function LibraryActions({ materialId, title }: { materialId: string; title: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingNotes, setIsGeneratingNotes] = useState(false);
  const [isGenerating, startGenerating] = useTransition();
  const [isDeleting, startDeleting] = useTransition();

  function handleGenerateNotes() {
    setError(null);
    setIsGeneratingNotes(true);
    startGenerating(() => {
      void fetch(`/api/materials/${materialId}/generate-notes`, { method: "POST" })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "AI notes generation failed.");
          }
          router.refresh();
        })
        .catch((generateError: unknown) => {
          setError(generateError instanceof Error ? generateError.message : "AI notes generation failed.");
        })
        .finally(() => setIsGeneratingNotes(false));
    });
  }

  function handleDelete() {
    if (!window.confirm(`Delete “${title}”? Flashcards you filed under it will stay, unfiled.`)) {
      return;
    }

    setError(null);
    startDeleting(async () => {
      await fetch(`/api/materials/${materialId}`, { method: "DELETE" })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Delete failed.");
          }
          router.refresh();
        })
        .catch((deleteError: unknown) => {
          setError(deleteError instanceof Error ? deleteError.message : "Delete failed.");
        });
    });
  }

  return (
    <div className="mt-4 grid gap-2">
      <div className="folio-library-actions">
        <button
          type="button"
          disabled={isGenerating || isGeneratingNotes || isDeleting}
          onClick={handleGenerateNotes}
          aria-describedby={"material-" + materialId}
          className="tool"
        >
          {isGeneratingNotes ? "Updating notes…" : "Regenerate AI notes"}
        </button>
        <button
          type="button"
          disabled={isGenerating || isGeneratingNotes || isDeleting}
          onClick={handleDelete}
          aria-describedby={"material-" + materialId}
          className="folio-quiet-danger"
        >
          {isDeleting ? "Deleting…" : "Delete material"}
        </button>
      </div>
      {isGeneratingNotes ? (
        <p className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-xs text-[color:var(--muted)]">
          Updating your notebook in Notes.
        </p>
      ) : null}
      {error ? <p role="alert" className="text-xs leading-5 text-rose-500">{error}</p> : null}
    </div>
  );
}
