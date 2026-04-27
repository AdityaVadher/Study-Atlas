"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function LibraryActions({ materialId }: { materialId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingFlashcards, setIsGeneratingFlashcards] = useState(false);
  const [isGenerating, startGenerating] = useTransition();
  const [isDeleting, startDeleting] = useTransition();

  function handleGenerate() {
    setError(null);
    setIsGeneratingFlashcards(true);
    startGenerating(() => {
      void fetch(`/api/materials/${materialId}/generate-cards`, { method: "POST" })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "AI generation failed.");
          }
          router.refresh();
        })
        .catch((generateError: unknown) => {
          setError(generateError instanceof Error ? generateError.message : "AI generation failed.");
        })
        .finally(() => setIsGeneratingFlashcards(false));
    });
  }

  function handleDelete() {
    if (!window.confirm("Delete this material and its generated flashcards?")) {
      return;
    }

    setError(null);
    startDeleting(() => {
      void fetch(`/api/materials/${materialId}`, { method: "DELETE" })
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
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isGenerating || isGeneratingFlashcards}
          onClick={handleGenerate}
          className="rounded-full border border-[color:var(--border-soft)] px-4 py-2 text-xs font-semibold transition hover:border-[color:var(--accent)]"
        >
          {isGeneratingFlashcards ? "Generating flashcards..." : "Generate AI Flashcards"}
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={handleDelete}
          className="rounded-full border border-rose-400/30 px-4 py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/10"
        >
          {isDeleting ? "Deleting..." : "Delete Textbook"}
        </button>
      </div>
      {isGeneratingFlashcards ? (
        <p className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-xs text-[color:var(--muted)]">
          Gemini is building the flashcards. They will appear after generation finishes.
        </p>
      ) : null}
      {error ? <p className="text-xs leading-5 text-rose-500">{error}</p> : null}
    </div>
  );
}
