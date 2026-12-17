"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import type { InkSnapshot } from "@/lib/ink-draft";

export class ReaderConflict extends Error {
  cloud: InkSnapshot;
  constructor(cloud: InkSnapshot) {
    super("Page changed on another device.");
    this.cloud = cloud;
  }
}

export class ReaderRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requestReader(input: object, owner?: string) {
  const response = await fetch("/api/reader", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(owner ? { "X-Study-Owner": owner } : {}) },
    signal: AbortSignal.timeout(65000),
    body: JSON.stringify(input),
  });
  const result = await response.json().catch(() => null);
  if (!result && response.ok) throw new Error("Missing save confirmation.");
  if (response.status === 409 && result?.cloud) throw new ReaderConflict(result.cloud);
  if (!response.ok) throw new ReaderRequestError(
    result?.error ?? (response.status === 413 ? "Page is too large. Undo the most recent marks." : "Request failed"),
    response.status,
  );
  return result;
}
export function Completion({ id, done, compact = false }: { id: string; done: boolean; compact?: boolean }) {
  const [complete, setComplete] = useState(done);
  const [status, setStatus] = useState("");
  const router = useRouter();
  return (
    <div className={compact ? "paper-done" : undefined}>
      <button
        className="tool"
        aria-pressed={complete}
        disabled={status === "Saving…"}
        onClick={async () => {
          setStatus("Saving…");
          try {
            await requestReader({ action: "done", id, done: !complete });
            setComplete(!complete);
            setStatus("");
            router.refresh();
          } catch {
            setStatus("Could not save. Try again.");
          }
        }}
      >
        {complete ? (compact ? "✓ Done" : "✓ Done · undo") : compact ? "Mark done" : "Mark paper done"}
      </button>
      <small role="status">{status}</small>
    </div>
  );
}

export function ReaderUpload({
  admin,
  notes,
  folderId,
  folderName,
  owner,
}: {
  admin: boolean;
  notes: boolean;
  folderId?: string | null;
  folderName?: string;
  owner?: string;
}) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const [noteStatus, setNoteStatus] = useState("");
  const [creating, setCreating] = useState(false);

  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setMenuOpen(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setMenuOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [menuOpen]);

  const upload = (
      <form
        className="grid min-w-0 grid-cols-1 gap-3 pb-3 pt-2 [&>input]:min-w-0 [&>input]:max-w-full"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget,
            fields = new FormData(form),
            file = fields.get("pdf") as File;
          if (file.size > 52428800 || !file.size)
            return setStatus("Choose a PDF up to 50 MB.");
          setBusy(true);
          setStatus("");
          try {
            setStatus("Uploading…");
            const { url, id } = await requestReader({ action: "upload" }, owner);
            const body = new FormData();
            body.append("cacheControl", "0");
            body.append("", file);
            const upload = await fetch(url, { method: "PUT", body });
            if (!upload.ok) throw new Error("PDF upload failed.");
            setStatus("Reading pages…");
            await requestReader({
              action: "register",
              id,
              title: fields.get("title") || file.name,
              kind: fields.get("kind"),
              published: fields.has("published"),
              mapping: String(fields.get("mapping") ?? "").trim(),
              folderId,
            }, owner);
            form.reset();
            setStatus(notes ? "PDF added." : "Added to Exam papers.");
            router.refresh();
          } catch (error) {
            setStatus(error instanceof Error ? error.message : "Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <small>
          {notes ? "Export handwritten pages from Samsung Notes as PDF. " : ""}
          Up to 50 MB. Private by default.
        </small>
        <input
          name="pdf"
          required
          type="file"
          accept="application/pdf"
          aria-label="PDF file"
        />
        <input
          name="title"
          maxLength={180}
          placeholder="Title (defaults to file name)"
          aria-label="Title"
        />
        <select name="kind" aria-label="Document type">
          {(notes
            ? ["Module", "Samsung Notes"]
            : ["Past paper", "MTP", "RTP"]
          ).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        {admin && (
          <>
            {!notes && (
              <label>
                Question map (optional)
                <small className="my-2 block">
                  One row per question, including unmapped questions. Enter
                  label | PDF page | percent from top | official card keys
                  separated by |. Omit keys for unlinked questions.
                </small>
                <textarea
                  className="w-full"
                  rows={4}
                  name="mapping"
                  placeholder={
                    "Q1(a) | 2 | 25 | FR-01-001 | FR-01-002\nQ1(b) | 2 | 60"
                  }
                />
              </label>
            )}
            <label>
              <input type="checkbox" name="published" /> Publish to all
              signed-in students
            </label>
          </>
        )}
        <button className="action justify-self-start" disabled={busy || creating}>
          Add PDF
        </button>
        <p role="status">{status}</p>
      </form>
  );

  if (!notes) return (
    <details className="surface min-w-0" id="add-paper">
      <summary className="min-h-11 cursor-pointer font-semibold">
        <span>Add exam paper PDF</span>
        <small className="subtle block font-normal">Keep the original pages, annotate them and mark the paper done.</small>
      </summary>
      {upload}
    </details>
  );

  return (
    <div ref={menu} className="relative z-30 shrink-0">
      <button ref={trigger} type="button" className="note-add" aria-label="Add Note" title="Add Note" aria-expanded={menuOpen}
        onClick={() => { setMenuOpen(!menuOpen); setShowPdf(false); }}>
        <span aria-hidden>+</span><span className="max-sm:hidden">Add Note</span>
      </button>
      {menuOpen && (
        <div className="note-menu surface absolute right-0 top-full mt-1 max-h-[65dvh] w-[min(21rem,calc(100vw-1rem))] overflow-auto !rounded-xl !p-3">
          <p className="mb-2 truncate text-xs text-[var(--muted)]">Save in {folderName ?? "Notes root"}</p>
          <form className="mb-2 flex flex-wrap gap-2" onSubmit={async (event) => {
            event.preventDefault();
            const title = new FormData(event.currentTarget).get("note-title");
            setCreating(true);
            setNoteStatus("");
            try {
              const { id } = await requestReader({ action: "new-note", title, folderId: folderId ?? null }, owner);
              setMenuOpen(false);
              router.push("/study/notes/" + id);
              router.refresh();
            } catch (error) {
              setNoteStatus(error instanceof Error ? error.message : "Try again.");
            } finally {
              setCreating(false);
            }
          }}>
            <input name="note-title" aria-label="New note title" placeholder="Note title (optional)" maxLength={180}
              className="w-full" />
            <button className="action" disabled={creating || busy}>New Note</button>
            {noteStatus && <p role="alert">{noteStatus}</p>}
          </form>
          <button type="button" className="tool" aria-expanded={showPdf}
            onClick={() => setShowPdf(!showPdf)}>Upload PDF</button>
          {showPdf && upload}
        </div>
      )}
    </div>
  );
}
