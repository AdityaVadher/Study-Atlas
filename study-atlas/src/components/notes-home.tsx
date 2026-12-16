"use client";

import { createContext, useContext, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  Notebook,
  PenLine,
  Search,
} from "lucide-react";
import type { FolderRecord } from "@/lib/types";
import type { NoteFile } from "./notes-library";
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

type Position = { document_id: string; document_type: string; page: number };

export function NotesHome({
  folder,
  position,
}: {
  folder?: string;
  position: Position | null;
}) {
  const library = useContext(NotesContext);
  const router = useRouter();
  const [list, setList] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!library) return null;
  const { files, folders, owner, admin, href } = library;
  const index = new Map(folders.map((f) => [f.id, f]));
  const active = folder ? index.get(folder) : undefined;
  const parent = active?.id ?? null;
  const trail: FolderRecord[] = [];
  for (
    let item = active;
    item && !trail.includes(item);
    item = item.parentId ? index.get(item.parentId) : undefined
  ) {
    trail.unshift(item);
  }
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
  const recent = files.find(
    (f) => f.id === position?.document_id && f.type === position.document_type,
  );
  const page =
    recent?.pages &&
    position &&
    position.page > 0 &&
    position.page <= recent.pages
      ? position.page
      : null;
  function reset() {
    setQuery("");
    setCreating(false);
    setError("");
  }
  return (
    <div className="notes-home" data-list={list}>
      <header>
        <h1 className="headline">Notes</h1>
        <label className="notes-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search all notes and folders"
            placeholder="Search notes and folders"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button
          className="tool"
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
      {!term && !active && recent && (
        <Link
          className="continue-note"
          prefetch={false}
          href={href(recent) + (page ? "?page=" + page : "")}
        >
          <Notebook size={22} />
          <span>Continue</span>
          <strong className="truncate">{recent.title}</strong>
          {page && <span>Page {page}</span>}
          <ArrowRight size={18} />
        </Link>
      )}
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
          {term && <span> / Search all</span>}
        </nav>
        <div className="setting-choice">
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
      {groups.length > 0 && (
        <ul className="folder-grid">
          {groups.map((f) => {
            const count = counts.get(f.id) ?? 0;
            return (
              <li key={f.id}>
                <Link href={folderUrl(f.id)} onNavigate={reset}>
                  <Folder
                    className="folder-symbol"
                    size={38}
                    fill="currentColor"
                    strokeWidth={1}
                  />
                  <span>
                    <strong>{f.name}</strong>
                    <small>
                      {count} {count === 1 ? "item" : "items"}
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
        <section>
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
                <li key={href(f)}>
                  <Link href={href(f)} prefetch={false} aria-label={f.title}>
                    <span className="file-symbol" data-kind={label}>
                      <Icon size={23} />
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
                        {term && f.folderId && index.has(f.folderId)
                          ? " · " + index.get(f.folderId)?.name
                          : ""}
                      </small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {!groups.length && !notes.length && (
        <p className="surface text-sm">
          {term
            ? "No matching folders or notes."
            : "Add a note, upload a PDF or create a folder here."}
        </p>
      )}
    </div>
  );
}
