"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
export function Completion({ id, done }: { id: string; done: boolean }) {
  const [complete, setComplete] = useState(done);
  const [status, setStatus] = useState("");
  const router = useRouter();
  return (
    <div>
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
        {complete ? "✓ Done · undo" : "Mark paper done"}
      </button>
      <small role="status">{status}</small>
    </div>
  );
}

export function ReaderUpload({
  admin,
  notes,
}: {
  admin: boolean;
  notes: boolean;
}) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <details className="surface">
      <summary className="font-bold flex items-center">
        ＋ Add {notes ? "module or Samsung Notes" : "paper"} PDF
      </summary>
      <form
        className="grid gap-4 mt-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget,
            fields = new FormData(form),
            file = fields.get("pdf") as File;
          if (file.size > 52428800 || !file.size)
            return setStatus("Choose a PDF up to 50 MB.");
          setBusy(true);
          try {
            setStatus("Uploading…");
            const { url, id } = await requestReader({ action: "upload" });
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
            });
            form.reset();
            setStatus("PDF added.");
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
        <button className="action justify-self-start" disabled={busy}>
          Add PDF
        </button>
        <p role="status">{status}</p>
      </form>
    </details>
  );
}
