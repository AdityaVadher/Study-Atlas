"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function UploadForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      className="grid grid-cols-1 gap-3 [&_input]:min-w-0 [&_label]:min-w-0 [&_select]:min-w-0 [&_textarea]:min-w-0"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const subject = String(formData.get("subject") ?? "").trim();
        formData.set("folderName", subject);
        formData.delete("folderId");
        setError(null);
        setNotice("");
        startTransition(async () => {
          await fetch("/api/materials", {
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
              setNotice("Notebook added to Notes under " + subject + ".");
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
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <label className="grid gap-2">
          <span className="text-sm font-semibold text-[color:var(--muted)]">
            Subject name
          </span>
          <input
            name="subject"
            required
            placeholder="e.g. Financial Reporting"
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
          />
        </label>
        <label className="grid gap-2">
          <span className="text-sm font-semibold text-[color:var(--muted)]">
            Material title
          </span>
          <input
            name="title"
            required
            placeholder="e.g. Revenue recognition"
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
          />
        </label>
      </div>
      <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6 text-[color:var(--muted)]">
        The subject becomes the folder in Notes. Include at least 40 readable words from a PDF, scan, text file or pasted text.
      </div>
      <div className="grid grid-cols-1 gap-3">
        <select
          aria-label="Material type"
          name="category"
          defaultValue="textbook"
          className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
        >
          <option value="textbook">Textbook</option>
          <option value="past-paper">Past paper (extract text)</option>
          <option value="question-bank">Question bank</option>
        </select>
        <input
          key={fileInputKey}
          aria-label="Material file"
          name="file"
          type="file"
          accept=".pdf,.txt,.md,image/*"
          className="w-full min-w-0 rounded-xl border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] px-4 py-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
        />
      </div>
      <textarea
        aria-label="Paste material text"
        name="pastedText"
        rows={7}
        placeholder="Paste chapter notes, textbook text, or typed solutions."
        className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-4 text-sm leading-6 outline-none"
      />
      {error && <p role="alert" className="text-sm font-medium">{error}</p>}
      <button className="action justify-self-start" type="submit" disabled={isPending}>
        {isPending ? "Creating notebook…" : "Create notebook"}
      </button>
      {notice && <p role="status" className="text-sm">{notice}</p>}
    </form>
  );
}
