"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  LayoutGrid,
  PanelRight,
  List,
  Notebook,
  NotebookPen,
  PenLine,
  Search,
  X,
} from "lucide-react";
import type { NoteResume } from "@/lib/notes-resume";
import type { FolderRecord } from "@/lib/types";
import type { NoteFile } from "./notes-library";
import { NoteInspector } from "./note-inspector";
import { ReviewSubjects } from "./review-subjects";
import { NotesCourseTree } from "./notes-course-tree";
import { useHandwrittenOnly, isHandwritten } from "./notes-filter";
import { courseTitle, groupCourseFiles, isCourseFile } from "@/lib/course-notes";
import { allStudySubjects, explicitStudySubject, noteSubjectHref, studySubjectKey, type StudySubject } from "@/lib/study-subjects";
import "./folio-notes.css";
import { ReaderUpload, requestReader } from "./reader-controls";

export const NotesContext = createContext<{
  files: NoteFile[];
  folders: FolderRecord[];
  subjects: StudySubject[];
  owner: string;
  admin: boolean;
  href: (file: NoteFile) => string;
} | null>(null);

export function folderUrl(id?: string | null) {
  return id ? "/study/notes?folder=" + encodeURIComponent(id) : "/study/notes";
}

export function NotesHome({
  folder,
  subject,
  recent,
}: {
  folder?: string;
  subject?: string;
  recent: NoteResume | null;
}) {
  const library = useContext(NotesContext);
  const selectedPaper = library?.subjects.find(item => item.key === subject);
  const router = useRouter();
  const [list, setList] = useState(true);
  const [handwrittenOnly, setHandwrittenOnly] = useHandwrittenOnly(library?.owner ?? "");
  const [selected, setSelected] = useState<string>();
  const sheet = useRef<HTMLDialogElement>(null);
  const [showSheet, setShowSheet] = useState(false);
  useEffect(() => {
    if (!showSheet) return;
    const dialog = sheet.current;
    const desktop = window.matchMedia("(min-width: 721px)");
    const close = () => dialog?.close();
    dialog?.showModal();
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [showSheet]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!library) return null;
  const { files: allFiles, folders, owner, admin, href, subjects } = library;
  // Published course PDFs have their own subject tree and never count as unfiled.
  const files = allFiles.filter(file => !isCourseFile(file) && (!handwrittenOnly || isHandwritten(file)));
  const courseFiles = handwrittenOnly ? [] : allFiles.filter(file => isCourseFile(file) && (!selectedPaper || courseTitle(file.title)?.subject === selectedPaper.key));
  const scope = selectedPaper?.key ?? allStudySubjects;
  const scopeHref = (url: string) => noteSubjectHref(url, scope);
  const index = new Map(folders.map((f) => [f.id, f]));
  const active = folder ? index.get(folder) : undefined;
  const parent = active?.id ?? null;
  function ancestors(id?: string | null) {
    const path: FolderRecord[] = [];
    for (
      let item = id ? index.get(id) : undefined;
      item && !path.includes(item);
      item = item.parentId ? index.get(item.parentId) : undefined
    )
      path.unshift(item);
    return path;
  }
  const trail = ancestors(parent);
  const folderPath = (id?: string | null) =>
    ancestors(id)
      .map((folder) => folder.name)
      .join(" / ") || "My folders";
  const term = query.trim().toLowerCase();
  const location = (id?: string | null) => (id && index.has(id) ? id : null);
  const scopedFiles = selectedPaper ? files.filter(file => {
    const key = file.subject ? studySubjectKey(file.subject) :
      explicitStudySubject(file.title, subjects) ??
      [...ancestors(file.folderId)].reverse().map(item => explicitStudySubject(item.name, subjects)).find(Boolean);
    return key === scope;
  }) : files;
  const scopedFolders = selectedPaper || handwrittenOnly
    ? new Set(scopedFiles.flatMap(file => ancestors(file.folderId).map(item => item.id)))
    : null;
  const groups = folders.filter((f) =>
    (!scopedFolders || scopedFolders.has(f.id)) &&
    (term ? f.name.toLowerCase().includes(term) : location(f.parentId) === parent),
  );
  // Selecting a subject at the root searches the full Notes collection.
  const notes = scopedFiles.filter((f) =>
    term
      ? (f.title + " " + (f.search ?? "")).toLowerCase().includes(term)
      : (selectedPaper && !parent) || location(f.folderId) === parent,
  );
  const treeFiles = courseFiles.filter(file => !term || (file.title + " " + (file.search ?? "")).toLowerCase().includes(term));
  const tree = !parent || term ? groupCourseFiles(treeFiles, subjects.map(item => item.key)) : [];
  const courseOrder = tree.flatMap(group => group.branches.flatMap(branch => branch.files));
  // Keyboard filtering walks personal matches first, then the course tree in display order.
  const found = term ? [...notes, ...courseOrder] : notes;
  const counts = new Map<string, number>();
  for (const id of [
    ...scopedFiles.map((f) => f.folderId),
    ...folders.filter(f => !scopedFolders || scopedFolders.has(f.id)).map((f) => f.parentId),
  ]) {
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const resumePath = recent?.href.split("?")[0];
  const scopedRecent = recent && [...scopedFiles, ...courseFiles].some(file => href(file) === resumePath) ? { ...recent, href: scopeHref(recent.href) } : null;
  const inspectable = [...notes, ...courseFiles];
  const inspected =
    inspectable.find((note) => href(note) === selected) ??
    inspectable.find((note) => href(note) === resumePath) ??
    notes[0];
  function selectNote(file: NoteFile) {
    setSelected(href(file));
    if (window.matchMedia("(max-width: 720px)").matches) {
      setShowSheet(true);
    }
  }
  function reset() {
    setSelected(undefined);
    setQuery("");
    setCreating(false);
    setError("");
  }
  function selectSubject(next: string) {
    reset();
    router.replace(noteSubjectHref(folderUrl(), next), { scroll: false });
  }
  function renderNote(f: NoteFile) {
    const course = isCourseFile(f);
    const ink = f.kind === "Handwritten";
    const side = f.type === "side";
    const label =
      side ? "Side note" : f.type === "guide"
        ? "Notebook"
        : f.type === "file"
          ? "File"
          : ink
            ? "Handwriting"
            : "PDF";
    const Icon = side ? NotebookPen : ink
      ? PenLine
      : f.type === "guide"
        ? Notebook
        : FileText;
    return (
      <li key={href(f)} data-selected={f === inspected}>
        <Link
          href={
            href(f) === resumePath && scopedRecent
              ? scopedRecent.href
              : scopeHref(href(f))
          }
          prefetch={false}
          aria-label={f.title}
          aria-description={
            (term || selectedPaper) && !course ? folderPath(f.folderId) : undefined
          }
        >
          <span className="file-symbol" data-kind={label}>
            <Icon size={20} aria-hidden />
          </span>
          <span>
            <strong>{course ? courseTitle(f.title)?.rest ?? f.title : f.title}</strong>
            <small>
              {course ? f.kind : label}
              {side && f.clips ? " · " + f.clips + (f.clips === 1 ? " clip" : " clips") : ""}
              {f.pages
                ? " · " +
                  f.pages +
                  (f.pages === 1 ? " page" : " pages")
                : ""}
              {(term || selectedPaper) && !course && " · " + folderPath(f.folderId)}
            </small>
          </span>
        </Link>
        <button
          type="button"
          className="folio-inspect"
          title="Show details"
          aria-pressed={f === inspected}
          aria-label={"Show details for " + f.title}
          onClick={() => selectNote(f)}
        >
          <PanelRight size={16} aria-hidden />
        </button>
      </li>
    );
  }
  const detail = (
    <>
      {inspected ? (
        <NoteInspector
          key={href(inspected)}
          file={inspected}
          owner={owner}
          path={isCourseFile(inspected) ? "Course material" : folderPath(inspected.folderId)}
          href={scopeHref(href(inspected))}
          recent={href(inspected) === resumePath ? scopedRecent : null}
        />
      ) : (
        <div className="folio-detail-empty">
          <Notebook size={24} />
          <h2>No document selected</h2>
          <p>Choose a note to see its details.</p>
        </div>
      )}
      {scopedRecent &&
        (!inspected || href(inspected) !== resumePath) &&
        !term &&
        !active && (
          <Link
            className="folio-return-note"
            prefetch={false}
            href={scopedRecent.href}
          >
            Continue {scopedRecent.title}
            {scopedRecent.page ? ` · Page ${scopedRecent.page}` : ""}{" "}
            <ArrowRight size={15} />
          </Link>
        )}
    </>
  );
  return (
    <div className="notes-home study-notes folio-notes study-paper-surface" data-list={list}
      data-subject={scope} data-paper-palette={selectedPaper?.icon}>
      <h1 className="sr-only">Notes</h1>
      <div className="folio-notes-workspace">
        <section className="folio-note-index" aria-label="Notes and folders">
          <div className="note-index-tools">
            <label className="notes-search">
              <Search size={17} />
              <input
                type="search"
                aria-label="Filter all notes and folders"
                placeholder="Filter notes"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSelected(undefined);
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || !term) return;
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setQuery("");
                    return;
                  }
                  if (
                    (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                    found.length
                  ) {
                    event.preventDefault();
                    const current = found.findIndex(
                      (note) => href(note) === selected,
                    );
                    const delta = event.key === "ArrowDown" ? 1 : -1;
                    const next =
                      current < 0
                        ? delta > 0
                          ? 0
                          : found.length - 1
                        : (current + delta + found.length) % found.length;
                    setSelected(href(found[next]));
                    return;
                  }
                  if (
                    event.key === "Enter" &&
                    selected &&
                    inspected &&
                    href(inspected) === selected
                  ) {
                    event.preventDefault();
                    router.push(
                      href(inspected) === resumePath && scopedRecent
                        ? scopedRecent.href
                        : scopeHref(href(inspected)),
                    );
                    reset();
                    return;
                  }
                  if (event.key !== "Enter" || groups.length + found.length !== 1)
                    return;
                  event.preventDefault();
                  router.push(
                    groups[0]
                      ? scopeHref(folderUrl(groups[0].id))
                      : href(found[0]) === resumePath && scopedRecent
                        ? scopedRecent.href
                        : scopeHref(href(found[0])),
                  );
                  reset();
                }}
              />
            </label>
            <button
              className="note-new-folder"
              aria-label="New folder"
              title="New folder"
              aria-expanded={creating}
              onClick={() => setCreating(!creating)}
            >
              <FolderPlus size={19} aria-hidden />
            </button>
            <ReaderUpload
              owner={owner}
              admin={admin}
              folderId={parent}
              folderName={active?.name}
              notes
            />
          </div>
          {creating && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={async (event) => {
                event.preventDefault();
                const name = new FormData(event.currentTarget).get("name");
                setBusy(true);
                try {
                  const result = await requestReader(
                    { action: "create-folder", name, folderId: parent },
                    owner,
                  );
                  reset();
                  router.push(scopeHref(folderUrl(result.id)));
                  router.refresh();
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Could not create folder.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input
                autoFocus
                name="name"
                aria-label="Folder name"
                required
                maxLength={100}
                placeholder="Folder name"
                className="tool min-w-0"
              />
              <button className="action" disabled={busy}>
                Create folder
              </button>
              <button
                type="button"
                className="tool"
                onClick={reset}
                disabled={busy}
              >
                Cancel
              </button>
              {error && <p role="alert">{error}</p>}
            </form>
          )}
          <div className="flex items-center gap-2 justify-between">
            <nav
              aria-label="Folder path"
              className="flex min-w-0 flex-wrap items-center gap-1 text-sm"
            >
              <Link href={scopeHref(folderUrl())} onNavigate={reset}>
                My folders
              </Link>
              {trail.map((item) => (
                <span key={item.id} className="flex min-w-0 items-center gap-1">
                  <ChevronRight size={15} />
                  <Link href={scopeHref(folderUrl(item.id))} onNavigate={reset}>
                    {item.name}
                  </Link>
                </span>
              ))}
            </nav>
            <div className="view-switch shrink-0" role="group" aria-label="Notes filter">
              <button type="button" aria-pressed={handwrittenOnly} aria-label="Handwritten only"
                title="Show only handwritten notes" onClick={() => setHandwrittenOnly(!handwrittenOnly)}>
                <PenLine size={17} aria-hidden />
              </button>
            </div>
            <div
              className="view-switch shrink-0"
              role="group"
              aria-label="Notes view"
            >
              <button
                aria-label="Grid view"
                aria-pressed={!list}
                onClick={() => setList(false)}
              >
                <LayoutGrid size={17} />
              </button>
              <button
                aria-label="List view"
                aria-pressed={list}
                onClick={() => setList(true)}
              >
                <List size={18} />
              </button>
            </div>
          </div>
          {term && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span role="status">
                {groups.length + found.length
                  ? `${groups.length + found.length} matching across all folders`
                  : "No matching folders or notes."}
              </span>
              {groups.length + found.length === 1 && (
                <span className="notes-filter-key">Press Enter to open</span>
              )}
              {found.length > 1 && (
                <span className="notes-filter-key">
                  ↑ ↓ to select · Enter to open
                </span>
              )}
              <button
                type="button"
                className="tool ghost"
                onClick={() => setQuery("")}
              >
                Clear filter
              </button>
            </div>
          )}
          {groups.length > 0 && (
            <ul className="folder-grid">
              {groups.map((f) => {
                const count = counts.get(f.id) ?? 0;
                return (
                  <li key={f.id}>
                    <Link href={scopeHref(folderUrl(f.id))} onNavigate={reset}>
                      <Folder className="folder-symbol" size={20} aria-hidden />
                      <span>
                        <strong>{f.name}</strong>
                        <small>
                          {count} {count === 1 ? "item" : "items"}
                          {term && " · " + folderPath(f.parentId)}
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {notes.length > 0 && (
            <section className="folio-note-results">
              <h2 className="mb-3 font-semibold">
                {term ? "Matching notes" : selectedPaper ? "Subject notes" : active ? "Notes" : "Unfiled notes"}{" "}
                <small>{notes.length}</small>
              </h2>
              <ul className="document-grid">
                {notes.map(renderNote)}
              </ul>
            </section>
          )}
          {tree.length > 0 && (
            <section className="folio-note-results folio-course-notes">
              <h2 className="mb-3 font-semibold">
                Course material <small>{courseOrder.length}</small>
              </h2>
              <NotesCourseTree tree={tree} subjects={subjects} owner={owner} filtering={Boolean(term)} renderFile={renderNote} />
            </section>
          )}
          {!term && !groups.length && !notes.length && !tree.length && (
            <p className="surface text-sm [overflow-wrap:anywhere]">
              {handwrittenOnly
                ? "No handwritten notes here. Turn off Handwritten to see everything."
                : selectedPaper
                ? "No notes match this subject. Tap the selected subject again to see all notes."
                : active ? `“${active.name}” is empty. Choose + to write here or upload a PDF.` : "No notes yet. Choose + to write here or upload a PDF."}
            </p>
          )}
        </section>
        {showSheet ? (
          <dialog ref={sheet} className="folio-detail-dialog" aria-label="Document details"
            onClose={() => setShowSheet(false)}>
            <button type="button" aria-label="Close details" onClick={() => sheet.current?.close()}>
              <X size={19} aria-hidden />
            </button>
            {detail}
          </dialog>
        ) : (
          <aside className="folio-note-detail folio-inline-detail" aria-label="Document details">
            {detail}
          </aside>
        )}
      </div>
      <div className="notes-subject-dock subject-bottom-dock">
        <ReviewSubjects subjects={subjects} selected={scope} onSelect={selectSubject} />
      </div>
    </div>
  );
}
