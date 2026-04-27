"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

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
      className="grid gap-4"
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
      <input
        name="title"
        required
        placeholder="Lecture note title"
        className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm"
      />
      <div className="grid gap-4 md:grid-cols-2">
        <select name="folderId" defaultValue="" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm">
          <option value="">No folder / new folder below</option>
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>{folder.name}</option>
          ))}
        </select>
        <input name="folderName" placeholder="New folder name" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm" />
      </div>
      <select name="materialId" defaultValue="" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm">
        <option value="">Not linked to a textbook</option>
        {materials.map((material) => (
          <option key={material.id} value={material.id}>{material.title}</option>
        ))}
      </select>
      <input name="driveUrl" placeholder="Google Drive link" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm" />
      <input name="file" type="file" accept=".pdf,.txt,.md,.doc,.docx,image/*" className="rounded-xl border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] px-4 py-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white" />
      <textarea name="noteText" rows={4} placeholder="Optional quick note or lecture summary" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6" />
      {error ? <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">{error}</p> : null}
      <button type="submit" disabled={isPending} className="rounded-full bg-[color:var(--accent)] px-5 py-3 text-sm font-semibold text-white">
        {isPending ? "Saving..." : "Save Lecture Note"}
      </button>
    </form>
  );
}
