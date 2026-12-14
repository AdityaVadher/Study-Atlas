"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Link, NotebookPen } from "lucide-react";

import type { FolderRecord, MaterialRecord } from "@/lib/types";

export function LectureNoteForm({
  folders,
  materials,
}: {
  folders: FolderRecord[];
  materials: MaterialRecord[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      className="lecture-upload grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        setError(null);
        startTransition(() => {
          void fetch("/api/lecture-notes", { method: "POST", body: formData })
            .then(async (response) => {
              if (!response.ok) {
                const body = (await response.json().catch(() => null)) as { error?: string } | null;
                throw new Error(body?.error ?? "Note save failed.");
              }
              formRef.current?.reset();
              router.refresh();
            })
            .catch((noteError: unknown) => {
              setError(noteError instanceof Error ? noteError.message : "Note save failed.");
            });
        });
      }}
    >
      <div className="grid gap-2">
        <label htmlFor="lecture-title" className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
          Lecture title
        </label>
        <input
          id="lecture-title"
          name="title"
          required
          placeholder="e.g. CH 1 Intro to FR"
          className="w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
          Attach to book
          <select name="materialId" defaultValue="" className="w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-medium normal-case tracking-normal text-[color:var(--foreground)] outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]">
            <option value="">Not linked to a book</option>
            {materials.map((material) => (
              <option key={material.id} value={material.id}>{material.title}</option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
          Save in folder
          <select name="folderId" defaultValue="" className="w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-medium normal-case tracking-normal text-[color:var(--foreground)] outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]">
            <option value="">No folder</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>{folder.name}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
        Or create folder
        <input name="folderName" placeholder="New folder name" className="w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-medium normal-case tracking-normal text-[color:var(--foreground)] outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]" />
      </label>

      <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
          Drive link
          <span className="relative block">
            <Link className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted)]" />
            <input name="driveUrl" placeholder="Paste Google Drive link" className="w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] py-3 pl-11 pr-4 text-sm font-medium normal-case tracking-normal text-[color:var(--foreground)] outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]" />
          </span>
        </label>

        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
          Upload file
          <span className="flex min-h-12 items-center gap-3 rounded-xl border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] px-4 py-2 text-sm font-medium normal-case tracking-normal text-[color:var(--foreground)]">
            <FileUp className="h-4 w-4 shrink-0 text-[color:var(--accent)]" />
            <input name="file" type="file" accept=".pdf,.txt,.md,.doc,.docx,image/*" className="min-h-11 min-w-0 flex-1 text-sm file:min-h-11 file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" />
          </span>
        </label>
      </div>

      <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
        Quick note
        <span className="relative block">
          <NotebookPen className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-[color:var(--muted)]" />
          <textarea name="noteText" rows={4} placeholder="Optional summary, class notes, or reminders" className="w-full resize-y rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] py-3 pl-11 pr-4 text-sm font-medium leading-6 normal-case tracking-normal text-[color:var(--foreground)] outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]" />
        </span>
      </label>

      {error ? <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-500">{error}</p> : null}
      <button type="submit" disabled={isPending} className="rounded-full bg-[color:var(--accent)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
        {isPending ? "Saving lecture note..." : "Save Lecture Note"}
      </button>
    </form>
  );
}
