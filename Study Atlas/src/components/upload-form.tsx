"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import type { FolderRecord } from "@/lib/types";

export function UploadForm({ folders = [] }: { folders?: FolderRecord[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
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
          void fetch("/api/materials", {
            method: "POST",
            body: formData,
          })
            .then(async (response) => {
              if (!response.ok) {
                const payload = (await response.json().catch(() => null)) as
                  | { error?: string }
                  | null;
                throw new Error(payload?.error ?? "Upload failed.");
              }
              formRef.current?.reset();
              setFileInputKey((current) => current + 1);
              router.refresh();
            })
            .catch((uploadError: unknown) => {
              setError(
                uploadError instanceof Error
                  ? uploadError.message
                  : "Upload failed.",
              );
            });
        });
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <input
          name="title"
          required
          placeholder="NCERT Biology Class 12"
          className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none"
        />
        <input
          name="subject"
          placeholder="Biology"
          className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none"
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <select
          name="folderId"
          defaultValue=""
          className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none"
        >
          <option value="">No folder / new folder below</option>
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </select>
        <input
          name="folderName"
          placeholder="New folder, e.g. FR Chapter 1"
          className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none"
        />
      </div>
      <div className="grid gap-4 md:grid-cols-[0.8fr_1.2fr]">
        <select
          name="category"
          defaultValue="textbook"
          className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none"
        >
          <option value="textbook">Textbook</option>
          <option value="past-paper">Past Paper</option>
          <option value="question-bank">Question Bank</option>
        </select>
        <input
          key={fileInputKey}
          name="file"
          type="file"
          accept=".pdf,.txt,.md,image/*"
          className="rounded-2xl border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] px-4 py-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
        />
      </div>
      <textarea
        name="pastedText"
        rows={7}
        placeholder="Paste chapter notes, textbook text, or typed solutions."
        className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-4 text-sm leading-6 outline-none"
      />
      {error ? (
        <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 dark:text-rose-100">
          {error}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm leading-6 text-[color:var(--muted)]">
          PDFs and scans are parsed, then routed into summaries, flashcards, notes,
          and topic intelligence.
        </p>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-[color:var(--accent)] px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          {isPending ? "Building..." : "Add Material"}
        </button>
      </div>
    </form>
  );
}
