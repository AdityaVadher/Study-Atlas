"use client";

import { createContext, useContext, useRef, useState } from "react";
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
  PenLine,
  Search,
} from "lucide-react";
import type { NoteResume } from "@/lib/notes-resume";
import type { FolderRecord } from "@/lib/types";
import type { NoteFile } from "./notes-library";
import { NoteInspector } from "./note-inspector";
import "./folio-notes.css";
import { ReaderUpload, requestReader } from "./reader-controls";

export const NotesContext = createContext<{
  files: NoteFile[];
  folders: FolderRecord[];
  owner: string;
  admin: boolean;
  href: (file: NoteFile) => string;
} | null>(null);

export function folderUrl(id?: string | null) {
  return id ? "/study/notes?folder=" + encodeURIComponent(id) : "/study/notes";
}

export function NotesHome({
  folder,
  recent,
}: {
  folder?: string;
  recent: NoteResume | null;
}) {
  const library = useContext(NotesContext);
  const router = useRouter();
  const [list, setList] = useState(true);
  const [selected, setSelected] = useState<string>();
  const inspector = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!library) return null;
  const { files, folders, owner, admin, href } = library;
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
  const groups = folders.filter((f) =>
    term
      ? f.name.toLowerCase().includes(term)
      : location(f.parentId) === parent,
  );
  const notes = files.filter((f) =>
    term
      ? (f.title + " " + (f.search ?? "")).toLowerCase().includes(term)
      : location(f.folderId) === parent,
  );
  const counts = new Map<string, number>();
  for (const id of [
    ...files.map((f) => f.folderId),
    ...folders.map((f) => f.parentId),
  ]) {
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const resumePath = recent?.href.split("?")[0];
  const inspected =
    notes.find((note) => href(note) === selected) ??
    notes.find((note) => href(note) === resumePath) ??
    notes[0];
  function selectNote(file: NoteFile) {
    setSelected(href(file));
    if (window.matchMedia("(max-width: 720px)").matches) {
      inspector.current?.focus({ preventScroll: true });
      inspector.current?.scrollIntoView({ block: "nearest" });
    }
  }
  function reset() {
    setSelected(undefined);
    setQuery("");
    setCreating(false);
    setError("");
  }
  return (
    <div className="notes-home study-notes folio-notes" data-list={list}>
      <header className="page-heading">
        <h1 className="headline">Notes</h1>
        <label className="notes-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Filter all notes and folders"
            placeholder="Filter notes and folders"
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
                notes.length
              ) {
                event.preventDefault();
                const current = notes.findIndex(
                  (note) => href(note) === selected,
                );
                const delta = event.key === "ArrowDown" ? 1 : -1;
                const next =
                  current < 0
                    ? delta > 0
                      ? 0
                      : notes.length - 1
                    : (current + delta + notes.length) % notes.length;
                setSelected(href(notes[next]));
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
                  href(inspected) === resumePath && recent
                    ? recent.href
                    : href(inspected),
                );
                reset();
                return;
              }
              if (event.key !== "Enter" || groups.length + notes.length !== 1)
                return;
              event.preventDefault();
              router.push(
                groups[0]
                  ? folderUrl(groups[0].id)
                  : href(notes[0]) === resumePath && recent
                    ? recent.href
                    : href(notes[0]),
              );
              reset();
            }}
          />
        </label>
        <button
          className="tool ghost"
          aria-expanded={creating}
          onClick={() => setCreating(!creating)}
        >
          <FolderPlus size={17} />
          New folder
        </button>
        <ReaderUpload
          owner={owner}
          admin={admin}
          folderId={parent}
          folderName={active?.name}
          notes
        />
      </header>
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
              router.push(folderUrl(result.id));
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
      <div className="folio-notes-workspace">
        <section className="folio-note-index" aria-label="Notes and folders">
          <div className="flex items-center gap-2 justify-between">
            <nav
              aria-label="Folder path"
              className="flex min-w-0 flex-wrap items-center gap-1 text-sm"
            >
              <Link href="/study/notes" onNavigate={reset}>
                My folders
              </Link>
              {trail.map((item) => (
                <span key={item.id} className="flex min-w-0 items-center gap-1">
                  <ChevronRight size={15} />
                  <Link href={folderUrl(item.id)} onNavigate={reset}>
                    {item.name}
                  </Link>
                </span>
              ))}
            </nav>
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
                {groups.length + notes.length
                  ? `${groups.length + notes.length} matching across all folders`
                  : "No matching folders or notes."}
              </span>
              {groups.length + notes.length === 1 && (
                <span className="notes-filter-key">Press Enter to open</span>
              )}
              {notes.length > 1 && (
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
                    <Link href={folderUrl(f.id)} onNavigate={reset}>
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
                {term ? "Matching notes" : active ? "Notes" : "Unfiled notes"}{" "}
                <small>{notes.length}</small>
              </h2>
              <ul className="document-grid">
                {notes.map((f) => {
                  const ink = f.kind === "Handwritten";
                  const label =
                    f.type === "guide"
                      ? "Notebook"
                      : f.type === "file"
                        ? "File"
                        : ink
                          ? "Handwriting"
                          : "PDF";
                  const Icon = ink
                    ? PenLine
                    : f.type === "guide"
                      ? Notebook
                      : FileText;
                  return (
                    <li key={href(f)} data-selected={f === inspected}>
                      <Link
                        href={
                          href(f) === resumePath && recent
                            ? recent.href
                            : href(f)
                        }
                        prefetch={false}
                        aria-label={f.title}
                        aria-description={
                          term ? folderPath(f.folderId) : undefined
                        }
                      >
                        <span className="file-symbol" data-kind={label}>
                          <Icon size={20} aria-hidden />
                        </span>
                        <span>
                          <strong>{f.title}</strong>
                          <small>
                            {label}
                            {f.pages
                              ? " · " +
                                f.pages +
                                (f.pages === 1 ? " page" : " pages")
                              : ""}
                            {term && " · " + folderPath(f.folderId)}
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
                })}
              </ul>
            </section>
          )}
          {!term && !groups.length && !notes.length && (
            <p className="surface text-sm [overflow-wrap:anywhere]">
              {active ? `“${active.name}” is empty.` : "No notes yet."} Choose
              Add Note to write here or upload a PDF.
            </p>
          )}
        </section>
        <aside
          ref={inspector}
          className="folio-note-detail"
          tabIndex={-1}
          aria-label="Document details"
        >
          {inspected ? (
            <NoteInspector
              key={href(inspected)}
              file={inspected}
              owner={owner}
              path={folderPath(inspected.folderId)}
              href={href(inspected)}
              recent={href(inspected) === resumePath ? recent : null}
            />
          ) : (
            <div className="folio-detail-empty">
              <Notebook size={24} />
              <h2>No document selected</h2>
              <p>Choose a note to see its details.</p>
            </div>
          )}
          {recent &&
            (!inspected || href(inspected) !== resumePath) &&
            !term &&
            !active && (
              <Link
                className="folio-return-note"
                prefetch={false}
                href={recent.href}
              >
                Continue {recent.title}
                {recent.page ? ` · Page ${recent.page}` : ""}{" "}
                <ArrowRight size={15} />
              </Link>
            )}
        </aside>
      </div>
    </div>
  );
}
