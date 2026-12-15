"use client";

import {
  BookOpen,
  ChevronDown,
  Copy,
  Download,
  PencilLine,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { NotebookEditor } from "@/components/notebook-editor";
import type { LectureNoteRecord, StudyGuide } from "@/lib/types";

function sourceIndex(text: string, index: number) {
  return text.toLowerCase().startsWith("source snippet:") ? index + 1 : null;
}

function cleanFileName(title: string) {
  return title.replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
}

function isPdfNote(note: LectureNoteRecord) {
  return note.mimeType === "application/pdf" || note.fileName?.toLowerCase().endsWith(".pdf");
}

function titleCase(value: string) {
  return value
    .split(" ")
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}

function makeReadableHeading(text: string, fallback: string) {
  const cleaned = text
    .replace(/^source snippet:\s*/i, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[.;]\s.*$/, "")
    .replace(/[,–-]\s.*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const trimmed = cleaned
    .replace(/^(the|a|an|this|these|it|they|firms?|company|entity|auditor|auditors)\s+/i, "")
    .replace(/^(must|should|shall|may|can|is|are|requires?|necessitates?|includes?)\s+/i, "")
    .trim();
  const words = trimmed.split(" ").filter(Boolean);

  if (words.length < 2) {
    return fallback;
  }

  return titleCase(words.slice(0, 7).join(" "));
}

function splitBulletHeading(text: string, fallback: string) {
  const cleaned = text.replace(/^source snippet:\s*/i, "");
  const match = cleaned.match(/^([^:]{3,64}):\s+(.+)$/);

  return {
    title: match ? match[1] : makeReadableHeading(cleaned, fallback),
    body: match ? match[2] : cleaned,
  };
}

function guideToMarkdown(guide: StudyGuide) {
  const lines = [`# ${guide.materialTitle}`, ""];

  if (guide.summary?.bullets.length) {
    lines.push("## Executive Summary", "");
    guide.summary.bullets.forEach((bullet) => lines.push(`- ${bullet}`));
    lines.push("");
  }

  guide.notes?.sections.forEach((section) => {
    lines.push(`## ${section.title}`, "");
    section.bullets.forEach((bullet) => lines.push(`- ${bullet}`));
    lines.push("");
  });

  return lines.join("\n");
}

function guideToHtml(guide: StudyGuide) {
  if (guide.notebookHtml) {
    return guide.notebookHtml;
  }

  const summary =
    guide.summary?.bullets.map((bullet) => `<li>${bullet}</li>`).join("") ?? "";
  const sections =
    guide.notes?.sections
      .map(
        (section) =>
          `<h2>${section.title}</h2><ul>${section.bullets
            .map((bullet) => `<li>${bullet.replace(/^source snippet:\s*/i, "")}</li>`)
            .join("")}</ul>`,
      )
      .join("") ?? "";

  return `<h1>${guide.materialTitle}</h1>${summary ? `<h2>Executive Summary</h2><ul>${summary}</ul>` : ""}${sections}`;
}

export function NotesWorkspace({
  activeGuide,
  activeLecture,
}: {
  activeGuide?: StudyGuide;
  activeLecture?: LectureNoteRecord;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [activeGenerationId, setActiveGenerationId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [outlineDefaultOpen, setOutlineDefaultOpen] = useState(true);
  const [outlineOpenState, setOutlineOpenState] = useState<Record<string, boolean>>({});
  const [isPending, startTransition] = useTransition();
  const activeLectureFileUrl = activeLecture?.localPath ? "/api/lecture-notes/" + activeLecture.id : null;
  const activeLectureIsPdf = activeLecture ? isPdfNote(activeLecture) : false;

  function regenerateNotes(materialId: string) {
    setError(null);
    setActiveGenerationId(materialId);
    startTransition(() => {
      void fetch(`/api/materials/${materialId}/generate-notes`, { method: "POST" })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "AI notes generation failed.");
          }
          router.refresh();
        })
        .catch((generationError: unknown) => {
          setError(
            generationError instanceof Error
              ? generationError.message
              : "AI notes generation failed.",
          );
        })
        .finally(() => setActiveGenerationId(null));
    });
  }

  function copyActiveGuide() {
    if (!activeGuide) {
      return;
    }

    void navigator.clipboard.writeText(guideToMarkdown(activeGuide));
  }

  function downloadActiveGuide() {
    if (!activeGuide) {
      return;
    }

    startTransition(() => {
      void fetch(`/api/notebooks/${activeGuide.materialId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: activeGuide.materialTitle,
          html: guideToHtml(activeGuide),
        }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Notebook export failed.");
          }
          return response.blob();
        })
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = `${cleanFileName(activeGuide.materialTitle)}_notebook.docx`;
          anchor.click();
          URL.revokeObjectURL(url);
        })
        .catch((downloadError: unknown) => {
          setError(
            downloadError instanceof Error ? downloadError.message : "Notebook export failed.",
          );
        });
    });
  }

  function deleteActiveNote() {
    if (!activeGuide && !activeLecture) {
      return;
    }

    const title = activeGuide?.materialTitle ?? activeLecture?.title ?? "this note";
    let endpoint = "";

    if (activeGuide) {
      endpoint = `/api/notebooks/${activeGuide.materialId}`;
    } else if (activeLecture) {
      endpoint = `/api/lecture-notes/${activeLecture.id}`;
    }

    if (!window.confirm(`Delete ${title}?`)) {
      return;
    }

    setError(null);
    startTransition(() => {
      void fetch(endpoint, { method: "DELETE" })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Note delete failed.");
          }
          router.replace("/study/notes");
          router.refresh();
        })
        .catch((deleteError: unknown) => {
          setError(deleteError instanceof Error ? deleteError.message : "Note delete failed.");
        });
    });
  }

  function setAllOutlineItems(open: boolean) {
    setOutlineDefaultOpen(open);
    setOutlineOpenState({});
  }

  function isOutlineItemOpen(id: string) {
    return outlineOpenState[id] ?? outlineDefaultOpen;
  }

  function setOutlineItemOpen(id: string, open: boolean) {
    setOutlineOpenState((current) => ({ ...current, [id]: open }));
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-[color:var(--panel-strong)]">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[color:var(--border-soft)] px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              {activeLectureFileUrl && <a className="tool" href={activeLectureFileUrl}>Open file</a>}
              {activeLecture?.driveUrl && <a className="tool" href={activeLecture.driveUrl}>Open Drive</a>}
              <button
                type="button"
                onClick={downloadActiveGuide}
                hidden={!activeGuide}
                className="rounded-lg p-2 text-[color:var(--foreground-soft)] transition hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)] disabled:opacity-40"
                aria-label="Download note"
              >
                <Download className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={copyActiveGuide}
                hidden={!activeGuide}
                className="rounded-lg p-2 text-[color:var(--foreground-soft)] transition hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)] disabled:opacity-40"
                aria-label="Copy note"
              >
                <Copy className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={deleteActiveNote}
                disabled={!activeGuide && !activeLecture}
                className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-500/10 disabled:opacity-40"
                aria-label="Delete note"
                title="Delete note"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsEditing((editing) => !editing)}
              hidden={!activeGuide}
              className="inline-flex items-center gap-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-2 text-sm font-semibold shadow-sm disabled:opacity-40"
            >
              {isEditing ? <BookOpen className="h-4 w-4" /> : <PencilLine className="h-4 w-4" />}
              {isEditing ? "Reading view" : "Edit notes"}
            </button>
          </div>

          <article className={`min-h-0 w-full flex-1 overflow-y-auto ${activeLecture ? "px-4 py-4" : "mx-auto max-w-[1040px] px-5 py-4 sm:px-8"}`}>
          {activeGuide ? (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--muted)]">
                    {activeGuide.category} notes
                  </p>
                  <h1 className="mt-1 break-words text-base font-semibold">
                    {activeGuide.materialTitle}
                  </h1>
                </div>
                <button
                  type="button"
                  disabled={isPending && activeGenerationId === activeGuide.materialId}
                  onClick={() => regenerateNotes(activeGuide.materialId)}
                  className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-2 text-sm font-semibold"
                >
                  <RefreshCw className={`h-4 w-4 ${activeGenerationId === activeGuide.materialId ? "animate-spin" : ""}`} />
                  {activeGenerationId === activeGuide.materialId ? "Generating..." : "Regenerate"}
                </button>
              </div>

              {activeGenerationId === activeGuide.materialId ? (
                <p className="mt-5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--accent-soft)] px-4 py-3 text-sm text-[color:var(--accent)]">
                  Your connected LLM provider is rebuilding this into fuller exam-style notes.
                </p>
              ) : null}
              {error ? (
                <p className="mt-5 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
                  {error}
                </p>
              ) : null}

              {isEditing ? (
                <div className="mt-4">
                  <NotebookEditor
                    key={activeGuide.materialId}
                    materialId={activeGuide.materialId}
                    title={activeGuide.materialTitle}
                    initialHtml={guideToHtml(activeGuide)}
                  />
                </div>
              ) : (
                <>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-[0.22em] text-[color:var(--muted)]">
                      Threaded outline
                    </p>
                    <div className="flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-1">
                      <button
                        type="button"
                        onClick={() => setAllOutlineItems(false)}
                        className="rounded-full px-3 py-1.5 text-xs font-semibold text-[color:var(--muted)] transition hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)]"
                      >
                        Collapse all
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllOutlineItems(true)}
                        className="rounded-full px-3 py-1.5 text-xs font-semibold text-[color:var(--muted)] transition hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)]"
                      >
                        Show all
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 border-l-2 border-[color:var(--border-soft)] pl-5">
                    <details
                      open={isOutlineItemOpen("summary")}
                      onToggle={(event) => setOutlineItemOpen("summary", event.currentTarget.open)}
                      className="group relative pb-8"
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-3">
                        <span className="absolute -left-[1.95rem] top-2 h-4 w-4 rounded-full border-2 border-[color:var(--accent)] bg-[color:var(--panel-strong)]" />
                        <span className="absolute -left-6 top-4 h-px w-5 bg-[color:var(--border-soft)]" />
                        <ChevronDown className="h-5 w-5 text-[color:var(--muted)] transition group-open:rotate-0 -rotate-90" />
                        <h2 className="text-xl font-bold tracking-tight text-[color:var(--foreground)]">Executive Summary</h2>
                      </summary>
                      <div className="mt-5 grid gap-3 border-l border-[color:var(--border-soft)] pl-5">
                        {activeGuide.summary?.bullets.map((bullet, index) => {
                          const summaryPoint = splitBulletHeading(bullet, `Summary ${index + 1}`);
                          return (
                            <details
                              key={bullet}
                              open={isOutlineItemOpen(`summary-${index}`)}
                              onToggle={(event) => setOutlineItemOpen(`summary-${index}`, event.currentTarget.open)}
                              className="group/point relative rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4"
                            >
                              <span className="absolute -left-[1.68rem] top-6 h-px w-6 bg-[color:var(--border-soft)]" />
                              <span className="absolute -left-[1.95rem] top-[1.18rem] h-2.5 w-2.5 rounded-full bg-[color:var(--accent)]/60" />
                              <summary className="flex cursor-pointer list-none items-center gap-3">
                                <ChevronDown className="h-4 w-4 shrink-0 text-[color:var(--muted)] transition group-open/point:rotate-0 -rotate-90" />
                                <h3 className="text-base font-semibold text-[color:var(--foreground)]">
                                  {summaryPoint.title}
                                </h3>
                              </summary>
                              <p className="mt-3 pl-7 text-sm leading-7 text-[color:var(--foreground-soft)]">
                                {summaryPoint.body}
                              </p>
                            </details>
                          );
                        })}
                      </div>
                    </details>

                    <div className="grid gap-6">
                      {activeGuide.notes?.sections.map((section) => {
                        const snippets = section.bullets
                          .map((bullet, index) => ({ bullet, index: sourceIndex(bullet, index) }))
                          .filter((item): item is { bullet: string; index: number } => item.index !== null);
                        return (
                          <details
                            key={section.title}
                            open={isOutlineItemOpen(`section-${section.title}`)}
                            onToggle={(event) => setOutlineItemOpen(`section-${section.title}`, event.currentTarget.open)}
                            className="group relative pb-8"
                          >
                            <summary className="flex cursor-pointer list-none items-center gap-3">
                              <span className="absolute -left-[1.95rem] top-2 h-4 w-4 rounded-full border-2 border-[color:var(--accent)] bg-[color:var(--panel-strong)]" />
                              <span className="absolute -left-6 top-4 h-px w-5 bg-[color:var(--border-soft)]" />
                              <ChevronDown className="h-5 w-5 text-[color:var(--muted)] transition group-open:rotate-0 -rotate-90" />
                              <h2 className="text-xl font-bold tracking-tight text-[color:var(--foreground)]">
                                {section.title}
                              </h2>
                            </summary>
                            <div className="mt-6 grid gap-3 border-l border-[color:var(--border-soft)] pl-5">
                              {section.bullets.map((bullet, index) => {
                                const snippetNumber = sourceIndex(bullet, index);
                                const bulletPoint = splitBulletHeading(bullet, `${section.title} ${index + 1}`);
                                return (
                                  <details
                                    key={`${section.title}-${bullet}`}
                                    open={isOutlineItemOpen(`section-${section.title}-${index}`)}
                                    onToggle={(event) => setOutlineItemOpen(`section-${section.title}-${index}`, event.currentTarget.open)}
                                    className="group/point relative rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4"
                                  >
                                    <span className="absolute -left-[1.68rem] top-6 h-px w-6 bg-[color:var(--border-soft)]" />
                                    <span className="absolute -left-[1.95rem] top-[1.18rem] h-2.5 w-2.5 rounded-full bg-[color:var(--accent)]/60" />
                                    <summary className="flex cursor-pointer list-none items-center gap-3">
                                      <ChevronDown className="h-4 w-4 shrink-0 text-[color:var(--muted)] transition group-open/point:rotate-0 -rotate-90" />
                                      <h3 className="text-base font-semibold text-[color:var(--foreground)]">
                                        {bulletPoint.title}
                                        {snippetNumber ? (
                                          <span className="ml-2 rounded-md border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-2 py-0.5 text-xs font-semibold text-[color:var(--muted)]">
                                            {snippetNumber}
                                          </span>
                                        ) : null}
                                      </h3>
                                    </summary>
                                    <p className="mt-3 pl-7 text-sm leading-7 text-[color:var(--foreground-soft)]">
                                      {bulletPoint.body}
                                    </p>
                                  </details>
                                );
                              })}
                            </div>
                            {snippets.length > 0 ? (
                              <div className="mt-6 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                                <p className="text-sm font-semibold">Source snippets</p>
                                <div className="mt-3 grid gap-3">
                                  {snippets.map((snippet) => (
                                    <p key={snippet.index} className="border-l-2 border-[color:var(--border-strong)] pl-3 text-sm leading-6 text-[color:var(--foreground-soft)]">
                                      <span className="mr-2 rounded-md border border-[color:var(--border-soft)] px-2 py-0.5 text-xs font-semibold">
                                        {snippet.index}
                                      </span>
                                      {snippet.bullet.replace(/^source snippet:\s*/i, "")}
                                    </p>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </details>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {activeLecture ? (
            <div className="flex h-full min-h-0 flex-col gap-2">
              <h1 className="break-words text-base font-semibold">{activeLecture.title}</h1>
              {activeLectureFileUrl && activeLectureIsPdf ? (
                <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)]">
                  <iframe
                    src={activeLectureFileUrl}
                    title={activeLecture.fileName ?? activeLecture.title}
                    className="h-full w-full bg-white"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-5">
                  <p className="text-base leading-7 text-[color:var(--foreground-soft)]">
                    {activeLecture.preview}
                  </p>
                </div>
              )}
            </div>
          ) : null}
          </article>
    </section>
  );
}
