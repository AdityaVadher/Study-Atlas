"use client";

import {
  BookOpen,
  ChevronDown,
  Copy,
  Download,
  FileText,
  FolderOpen,
  PanelLeft,
  PencilLine,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { NotebookEditor } from "@/components/notebook-editor";
import type { LectureNoteRecord, StudyGuide } from "@/lib/types";

type ActiveDoc =
  | { type: "guide"; id: string }
  | { type: "lecture"; id: string };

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
  guides,
  lectureNotes,
}: {
  guides: StudyGuide[];
  lectureNotes: LectureNoteRecord[];
}) {
  const router = useRouter();
  const firstGuide = guides[0] ? { type: "guide" as const, id: guides[0].materialId } : null;
  const firstLecture = lectureNotes[0] ? { type: "lecture" as const, id: lectureNotes[0].id } : null;
  const [activeDoc, setActiveDoc] = useState<ActiveDoc | null>(firstGuide ?? firstLecture);
  const [fileTab, setFileTab] = useState<"live" | "all">("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activeGenerationId, setActiveGenerationId] = useState<string | null>(null);
  const [isFilePanePinned, setIsFilePanePinned] = useState(false);
  const [isFilePaneHovered, setIsFilePaneHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [outlineDefaultOpen, setOutlineDefaultOpen] = useState(true);
  const [outlineOpenState, setOutlineOpenState] = useState<Record<string, boolean>>({});
  const [isPending, startTransition] = useTransition();
  const isFilePaneExpanded = isFilePanePinned || isFilePaneHovered;
  const activeGuide = useMemo(
    () =>
      activeDoc?.type === "guide"
        ? guides.find((guide) => guide.materialId === activeDoc.id) ?? null
        : null,
    [activeDoc, guides],
  );
  const activeLecture = useMemo(
    () =>
      activeDoc?.type === "lecture"
        ? lectureNotes.find((note) => note.id === activeDoc.id) ?? null
        : null,
    [activeDoc, lectureNotes],
  );
  const activeLectureFileUrl = activeLecture?.localPath ? "/api/lecture-notes/" + activeLecture.id : null;
  const activeLectureIsPdf = activeLecture ? isPdfNote(activeLecture) : false;
  const normalizedSearch = search.trim().toLowerCase();
  const filteredGuides = useMemo(
    () =>
      normalizedSearch
        ? guides.filter((guide) =>
            guide.materialTitle.toLowerCase().includes(normalizedSearch),
          )
        : guides,
    [guides, normalizedSearch],
  );
  const filteredLectureNotes = useMemo(
    () =>
      normalizedSearch
        ? lectureNotes.filter((note) => note.title.toLowerCase().includes(normalizedSearch))
        : lectureNotes,
    [lectureNotes, normalizedSearch],
  );
  const liveActivity = useMemo(
    () =>
      [
        ...guides.map((guide) => ({
          id: `guide-${guide.materialId}`,
          type: "guide" as const,
          doc: { type: "guide" as const, id: guide.materialId },
          title: guide.materialTitle,
          detail: "Generated study notes",
          createdAt: "",
        })),
        ...lectureNotes.map((note) => ({
          id: `lecture-${note.id}`,
          type: "lecture" as const,
          doc: { type: "lecture" as const, id: note.id },
          title: note.title,
          detail: note.folderName ?? "Lecture upload",
          createdAt: note.createdAt,
        })),
      ]
        .filter((item) => item.title.toLowerCase().includes(normalizedSearch))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 12),
    [guides, lectureNotes, normalizedSearch],
  );

  function closeWorkspace() {
    setActiveDoc(null);
    setIsEditing(false);
    setIsFilePanePinned(false);
    setIsFilePaneHovered(false);
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]") && !(event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input,textarea,select")))) {
        closeWorkspace();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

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
          setActiveDoc(null);
          setIsEditing(false);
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
    <section className="notes-workspace min-w-0 flex h-[min(880px,calc(100vh-5.5rem))] min-h-[560px] flex-col overflow-hidden rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] text-[color:var(--foreground)] shadow-[0_24px_70px_var(--shadow-color)]">
      <div className="shrink-0 flex items-start justify-between gap-2 sm:gap-4 border-b border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-4">
          <div className="inline-flex shrink-0 rounded-xl bg-[color:var(--panel)] p-1">
            {[
              ["live", "Live Activity"],
              ["all", "All Files"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setFileTab(value as "live" | "all");
                  if (window.matchMedia("(max-width: 1023px)").matches) setIsFilePanePinned(true);
                }}
                className={`rounded-lg px-2 sm:px-5 py-2 text-sm font-semibold transition ${
                  fileTab === value
                    ? "bg-[color:var(--panel-strong)] shadow-sm"
                    : "text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {activeGuide || activeLecture ? (
            <div className="flex flex-wrap min-w-0 items-center gap-3 sm:border-l border-[color:var(--border-soft)] pl-4">
              <div className="min-w-0">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                  {activeGuide ? `${activeGuide.category} notes` : activeLecture?.folderName ?? "Lecture note"}
                </p>
                <h2 className="truncate text-sm font-semibold text-[color:var(--foreground)]">
                  {activeGuide?.materialTitle ?? activeLecture?.title}
                </h2>
              </div>
              {activeLectureFileUrl ? (
                <a
                  href={activeLectureFileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-1.5 text-xs font-semibold"
                >
                  Open file
                </a>
              ) : null}
              {activeLecture?.driveUrl ? (
                <a
                  href={activeLecture.driveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-1.5 text-xs font-semibold"
                >
                  Open Drive
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-3 text-[color:var(--muted)]">
          <button
            type="button"
            onClick={closeWorkspace}
            className="hidden sm:block rounded-md bg-[color:var(--panel)] px-2 py-1 text-xs font-semibold transition hover:text-[color:var(--foreground)]"
          >
            Esc
          </button>
          <button
            type="button"
            onClick={closeWorkspace}
            className="grid place-items-center rounded-lg p-1 transition hover:bg-[color:var(--panel)] hover:text-[color:var(--foreground)]"
            aria-label="Close notes workspace"
            title="Close notes workspace"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        className={`grid grid-cols-[minmax(0,1fr)] min-h-0 flex-1 transition-[grid-template-columns,grid-template-rows] duration-300 ${
          isFilePaneExpanded
            ? "grid-rows-[minmax(260px,38%)_minmax(0,1fr)] lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-1"
            : "grid-rows-[56px_minmax(0,1fr)] lg:grid-cols-[58px_minmax(0,1fr)] lg:grid-rows-1"
        }`}
      >
        <aside
          data-expanded={isFilePaneExpanded}
          onMouseEnter={() => setIsFilePaneHovered(window.matchMedia("(min-width: 1024px) and (hover: hover)").matches)}
          onMouseLeave={() => setIsFilePaneHovered(false)}
          className={`flex min-h-0 flex-col overflow-hidden border-b border-[color:var(--border-soft)] bg-[color:var(--panel)] transition-[padding] duration-300 lg:border-b-0 lg:border-r ${
            isFilePaneExpanded ? "p-4" : "p-2"
          }`}
        >
          {isFilePaneExpanded ? (
            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted)]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search Files"
                className="w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] py-3 pl-11 pr-4 text-sm outline-none transition placeholder:text-[color:var(--muted)] focus:border-[color:var(--border-strong)]"
              />
            </label>
          ) : (
            <div className="grid place-items-center rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-3 text-[color:var(--muted)]">
              <Search className="h-4 w-4" />
            </div>
          )}

          <div className={isFilePaneExpanded ? "mt-3 min-h-0 flex-1 overflow-y-auto pr-1" : "mt-3 grid justify-items-center gap-3"}>
            {fileTab === "live" ? (
              <>
                <div className="flex items-center gap-2 px-2">
                  <RefreshCw className="h-5 w-5 text-[color:var(--accent)]" />
                  {isFilePaneExpanded ? (
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">Recent activity</p>
                  ) : null}
                </div>
                <div className={isFilePaneExpanded ? "mt-3 grid gap-2" : "grid gap-3"}>
                  {liveActivity.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveDoc(item.doc);
                        setIsEditing(false);
                      }}
                      title={item.title}
                      className={`flex w-full items-center rounded-xl text-left transition ${
                        isFilePaneExpanded ? "gap-3 px-3 py-2.5" : "justify-center p-3"
                      } ${
                        activeDoc?.type === item.doc.type && activeDoc.id === item.doc.id
                          ? "bg-[color:var(--accent-soft)] text-[color:var(--accent)]"
                          : "hover:bg-[color:var(--panel-strong)]"
                      }`}
                    >
                      {item.type === "guide" ? (
                        <FileText className="h-5 w-5 shrink-0 text-[color:var(--accent)]" />
                      ) : (
                        <BookOpen className="h-5 w-5 shrink-0 text-[color:var(--accent)]" />
                      )}
                      {isFilePaneExpanded ? (
                        <span>
                          <span className="line-clamp-1 text-sm font-semibold leading-5 text-[color:var(--foreground)]">
                            {item.title}
                          </span>
                          <span className="mt-0.5 block text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                            {item.detail}
                          </span>
                        </span>
                      ) : (
                        <span className="sr-only">{item.title}</span>
                      )}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
            <div className="flex items-center gap-2 px-2">
              <FolderOpen className="h-5 w-5 text-[color:var(--accent)]" />
              {isFilePaneExpanded ? (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">Generated</p>
                  <ChevronDown className="h-4 w-4 text-[color:var(--muted)]" />
                </>
              ) : null}
            </div>

            <div className={isFilePaneExpanded ? "mt-3 grid gap-2" : "grid gap-3"}>
              {filteredGuides.map((guide) => (
                <button
                  key={guide.materialId}
                  type="button"
                  onClick={() => {
                    setActiveDoc({ type: "guide", id: guide.materialId });
                    setIsEditing(false);
                  }}
                  title={guide.materialTitle}
                  className={`flex w-full items-center rounded-xl text-left transition ${
                    isFilePaneExpanded ? "gap-3 px-3 py-2.5" : "justify-center p-3"
                  } ${
                    activeDoc?.type === "guide" && activeDoc.id === guide.materialId
                      ? "bg-[color:var(--accent-soft)] text-[color:var(--accent)]"
                      : "hover:bg-[color:var(--panel-strong)]"
                  }`}
                >
                  <FileText className="h-5 w-5 shrink-0 text-[color:var(--accent)]" />
                  {isFilePaneExpanded ? (
                    <span>
                      <span className="line-clamp-1 text-sm font-semibold leading-5 text-[color:var(--foreground)]">
                        {guide.materialTitle}
                      </span>
                      <span className="mt-0.5 block text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                        Notes
                      </span>
                    </span>
                  ) : (
                    <span className="sr-only">{cleanFileName(guide.materialTitle)}_notes.md</span>
                  )}
                </button>
              ))}
            </div>

            <div className={isFilePaneExpanded ? "mt-6 flex items-center gap-2 px-2" : "mt-2 flex items-center gap-3 px-2"}>
              <FolderOpen className="h-5 w-5 text-[color:var(--accent)]" />
              {isFilePaneExpanded ? (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">Lecture files</p>
                  <ChevronDown className="h-4 w-4 -rotate-90 text-[color:var(--muted)]" />
                </>
              ) : null}
            </div>

            <div className={isFilePaneExpanded ? "mt-3 grid gap-2" : "grid gap-3"}>
              {filteredLectureNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    setActiveDoc({ type: "lecture", id: note.id });
                    setIsEditing(false);
                  }}
                  title={note.title}
                  className={`flex w-full items-center rounded-xl text-left transition ${
                    isFilePaneExpanded ? "gap-3 px-3 py-2.5" : "justify-center p-3"
                  } ${
                    activeDoc?.type === "lecture" && activeDoc.id === note.id
                      ? "bg-[color:var(--accent-soft)] text-[color:var(--accent)]"
                      : "hover:bg-[color:var(--panel-strong)]"
                  }`}
                >
                  <BookOpen className="h-5 w-5 shrink-0 text-[color:var(--accent)]" />
                  {isFilePaneExpanded ? (
                    <span>
                      <span className="line-clamp-1 text-sm font-semibold leading-5 text-[color:var(--foreground)]">
                        {note.title}
                      </span>
                      <span className="mt-0.5 block text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                        {note.folderName ?? "Lecture note"}
                      </span>
                    </span>
                  ) : (
                    <span className="sr-only">{note.title}</span>
                  )}
                </button>
              ))}
              {isFilePaneExpanded && filteredGuides.length === 0 && filteredLectureNotes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] px-4 py-5 text-sm text-[color:var(--muted)]">
                  No files match your search.
                </p>
              ) : null}
            </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={downloadActiveGuide}
            disabled={!activeGuide}
            className={`mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] text-sm font-semibold disabled:opacity-50 ${
              isFilePaneExpanded ? "px-4 py-3" : "p-3"
            }`}
            title="Download all files"
          >
            <Download className="h-4 w-4" />
            {isFilePaneExpanded ? "Download All Files" : <span className="sr-only">Download All Files</span>}
          </button>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-col bg-[color:var(--panel-strong)]">
          <div className="z-10 shrink-0 flex flex-wrap items-center justify-between gap-1 border-b border-[color:var(--border-soft)] bg-[color:var(--panel-strong)]/95 px-4 py-2 backdrop-blur">
            <div className="flex items-center gap-1 sm:gap-4">
              <button
                type="button"
                onClick={() => setIsFilePanePinned((isPinned) => !isPinned)}
                className="inline-flex items-center gap-2 rounded-lg p-2 text-[color:var(--foreground-soft)] transition hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)]"
                aria-expanded={isFilePaneExpanded}
                aria-label={isFilePanePinned ? "Unpin file pane" : "Pin file pane"}
                title={isFilePanePinned ? "Unpin file pane" : "Pin file pane"}
              >
                <PanelLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={downloadActiveGuide}
                disabled={!activeGuide}
                className="rounded-lg p-2 text-[color:var(--foreground-soft)] transition hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)] disabled:opacity-40"
                aria-label="Download note"
              >
                <Download className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={copyActiveGuide}
                disabled={!activeGuide}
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
              disabled={!activeGuide}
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
                  <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-[color:var(--foreground)] sm:text-4xl">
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
            <div className="flex min-h-full flex-col">
              {activeLectureFileUrl && activeLectureIsPdf ? (
                <div className="min-h-[720px] flex-1 overflow-hidden rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)]">
                  <iframe
                    src={activeLectureFileUrl}
                    title={activeLecture.fileName ?? activeLecture.title}
                    className="h-[min(80vh,860px)] min-h-[720px] w-full bg-white"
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
          {!activeGuide && !activeLecture ? (
            <div className="grid min-h-[360px] place-items-center text-center">
              <div>
                <h3 className="text-xl font-semibold">No notes yet</h3>
                <p className="mt-2 text-sm text-[color:var(--muted)]">
                  Upload a textbook in the database to generate notes.
                </p>
              </div>
            </div>
          ) : null}
          </article>
        </main>
      </div>
    </section>
  );
}
