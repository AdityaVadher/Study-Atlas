"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Eye,
  FileText,
  Notebook,
  PenLine,
} from "lucide-react";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import type { NoteResume } from "@/lib/notes-resume";
import type { NoteFile } from "./notes-library";
import { paint } from "@/lib/ink-tools";
import type { Stroke } from "@/lib/reader-types";
import { requestReader } from "./reader-controls";

function Preview({
  id,
  owner,
  page,
}: {
  id: string;
  owner: string;
  page: number;
}) {
  const [lines, setLines] = useState<Stroke[]>([]);
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    let task: PDFDocumentLoadingTask | undefined;
    let closed = false;
    async function load() {
      const modulePath = "/pdf.min.mjs";
      const [api, { url }, marks] = await Promise.all([
        import(
          /* webpackIgnore: true */ /* turbopackIgnore: true */ modulePath
        ) as Promise<typeof import("pdfjs-dist")>,
        requestReader({ action: "open", id }, owner),
        requestReader({ action: "load", id, page }, owner),
      ]);
      if (closed) return;
      api.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      task = api.getDocument({ url, isEvalSupported: false });
      const doc = await task.promise;
      const preview = await doc.getPage(page);
      const canvas = ref.current;
      if (closed || !canvas) return;
      const original = preview.getViewport({ scale: 1 });
      const viewport = preview.getViewport({
        scale: Math.min(720 / original.width, 960 / original.height, 2),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await preview.render({ canvas, viewport }).promise;
      if (!closed) {
        setLines(marks.value);
        setState("ready");
      }
    }
    void load().catch(() => {
      if (!closed) setState("error");
    });
    return () => {
      closed = true;
      void task?.destroy().catch(() => {});
    };
  }, [id, owner, page]);

  return (
    <>
      <canvas
        ref={ref}
        hidden={state !== "ready"}
        aria-label={`PDF preview, page ${page}`}
        role="img"
      />
      {state === "ready" && lines.length > 0 && (
        <svg
          viewBox="0 0 1000 1000"
          aria-hidden
          preserveAspectRatio="none"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {lines.map((line, i) => (
            <polyline
              key={i}
              {...paint(line)}
              points={line.points
                .map(([x, y]) => x * 1000 + "," + y * 1000)
                .join(" ")}
            />
          ))}
        </svg>
      )}
      {state !== "ready" && (
        <p role="status">
          {state === "error"
            ? "Preview unavailable. Open the PDF to read it."
            : `Loading page ${page}…`}
        </p>
      )}
    </>
  );
}

export function NoteInspector({
  file,
  owner,
  path,
  href,
  recent,
}: {
  file: NoteFile;
  owner: string;
  path: string;
  href: string;
  recent: NoteResume | null;
}) {
  const [preview, setPreview] = useState(false);
  const pdf = file.type === "reader" && file.kind !== "Handwritten";
  const Icon = pdf
    ? FileText
    : file.kind === "Handwritten"
      ? PenLine
      : Notebook;
  const label = file.type === "side"
    ? "Side note"
    : pdf
    ? "PDF"
    : file.kind === "Handwritten"
      ? "Handwriting"
      : file.type === "guide"
        ? "Notebook"
        : "File";
  const page = recent?.page ?? 1;
  return (
    <article className="folio-note-sheet">
      <div className="folio-detail-kicker">
        <Icon size={17} />
        {label} <span>·</span> {path}
      </div>
      <h2>{file.title}</h2>
      <p className="folio-detail-meta">
        {recent?.page
          ? `Page ${recent.page}${file.pages ? ` of ${file.pages}` : ""} · Last opened`
          : file.pages
            ? `${file.pages} ${file.pages === 1 ? "page" : "pages"}`
            : label}
      </p>
      <div className="folio-detail-actions">
        <Link
          aria-label={
            recent
              ? "Continue " +
                file.title +
                (recent.page ? " Page " + recent.page : "")
              : undefined
          }
          className="folio-open-note"
          prefetch={false}
          href={recent?.href ?? href}
        >
          <BookOpen size={16} aria-hidden />
          {recent ? "Continue" : "Open note"}
          {recent?.page ? <span>Page {recent.page}</span> : null}
          <ArrowRight size={16} aria-hidden />
        </Link>
        {pdf && (
          <button
            type="button"
            aria-expanded={preview}
            className="folio-preview-note"
            onClick={() => setPreview(!preview)}
          >
            <Eye size={16} aria-hidden />{" "}
            {preview ? "Hide preview" : `Preview page ${page}`}
          </button>
        )}
      </div>
      {preview && (
        <div className="folio-pdf-preview">
          <Preview id={file.id} owner={owner} page={page} />
        </div>
      )}
    </article>
  );
}
