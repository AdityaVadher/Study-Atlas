"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isCourseFile } from "@/lib/course-notes";
import { NotesContext, folderUrl } from "./notes-home";
import { MiniFocus } from "./mini-focus";
import { ThemeToggle } from "./theme-toggle";
import { PanelLeft, ArrowLeft, Menu, FileText, Folder, FolderPlus, ChevronRight, X, PenLine, NotebookPen } from "lucide-react";
import { useHandwrittenOnly, isHandwritten } from "./notes-filter";
import type { FolderRecord } from "@/lib/types";
import { rememberNote } from "./reading-position";
import { ReaderUpload, requestReader } from "./reader-controls";
import { allStudySubjects, noteSubjectHref, type StudySubject } from "@/lib/study-subjects";

export type NoteFile = {
  id: string;
  title: string;
  type: "reader" | "guide" | "file" | "side";
  folderId: string | null;
  owned: boolean;
  search?: string;
  subject?: string;
  pages?: number;
  kind?: string;
  published?: boolean;
  /** Side notes: how many clips they hold. */
  clips?: number;
};

function href(file: NoteFile) {
  return file.type === "side"
    ? `/study/notes/${file.id}?note=open`
    : file.type === "reader"
    ? `/study/notes/${file.id}`
    : `/study/notes/existing/${file.type}/${file.id}`;
}

export function NotesLibrary({ owner, admin, files, folders, subjects, children }: {
  owner: string;
  admin: boolean;
  files: NoteFile[];
  folders: FolderRecord[];
  subjects: StudySubject[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const requestedSubject = useSearchParams().get("subject");
  const activeSubject = subjects.find(item => item.key === requestedSubject);
  const scopeHref = (url: string) => noteSubjectHref(url, activeSubject?.key ?? allStudySubjects);
  const drawer = useRef<HTMLDialogElement>(null);
  const folderById = new Map(folders.map((folder) => [folder.id, folder]));
  const [selected, setSelected] = useState<string | null>();
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [search, setSearch] = useState("");
  const [handwrittenOnly, setHandwrittenOnly] = useHandwrittenOnly(owner);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const current = files.find((file) => href(file) === pathname);
  const selection = selected === undefined ? current?.folderId : selected;
  const folderId = selection && folderById.has(selection) ? selection : null;
  const currentType = current?.type;
  const currentId = current?.id;
  useEffect(() => {
    if (currentId && currentType && currentType !== "reader" && currentType !== "side") {
      rememberNote(owner, currentId, currentType, 1);
    }
  }, [owner, currentId, currentType]);
  const [openTabs, setOpenTabs] = useState(() => ({
    active: pathname,
    paths: pathname.startsWith("/study/notes/") ? [pathname] : [],
  }));
  if (openTabs.active !== pathname) {
    const shouldOpen = pathname.startsWith("/study/notes/") && !openTabs.paths.includes(pathname);
    setOpenTabs({ active: pathname, paths: shouldOpen ? [...openTabs.paths, pathname] : openTabs.paths });
  }
  const fileByPath = new Map(files.map((file) => [href(file), file]));
  const tabs = openTabs.paths.flatMap((path) => {
    const file = fileByPath.get(path);
    return file ? [{ path, title: file.title }] : [];
  });
  const activeTab = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname, tabs.length]);
  if (pathname === "/study/notes") {
    return <NotesContext.Provider value={{ files, folders, owner, admin, href, subjects }}>
      {children}
    </NotesContext.Provider>;
  }
  const term = search.trim().toLowerCase();
  const visibleFolders = new Set<string>();
  function folderPath(id: string | null) {
    const path: FolderRecord[] = [];
    const seen = new Set<string>();
    for (let folder = id ? folderById.get(id) : undefined; folder && !seen.has(folder.id); ) {
      seen.add(folder.id);
      path.push(folder);
      folder = folder.parentId ? folderById.get(folder.parentId) : undefined;
    }
    return path;
  }
  const matchesFolder = (folder: FolderRecord) => folder.name.toLowerCase().includes(term);
  if (term) {
    for (const folder of folders) {
      const path = folderPath(folder.id);
      if (path.some(matchesFolder)) path.forEach((item) => visibleFolders.add(item.id));
    }
  }
  // Course PDFs live in the Notes home course tree, not the personal folder list.
  const matches = files.filter((file) => {
    if (isCourseFile(file)) return false;
    if (handwrittenOnly && !isHandwritten(file)) return false;
    if (handwrittenOnly) folderPath(file.folderId).forEach((item) => visibleFolders.add(item.id));
    if (!term) return true;
    const path = folderPath(file.folderId);
    const match = `${file.title} ${file.search ?? ""}`.toLowerCase().includes(term) || path.some(matchesFolder);
    if (match) path.forEach((item) => visibleFolders.add(item.id));
    return match;
  });

  function renderFiles(parent: string | null) {
    return matches.filter((file) => {
      const location = file.folderId && folderById.has(file.folderId) ? file.folderId : null;
      return location === parent;
    }).map((file) => (
      <li key={href(file)}>
        <Link
          className="note-file"
          href={scopeHref(href(file))}
          data-note-switch
          aria-current={pathname === href(file) ? "page" : undefined}
          onClick={() => {
            setSelected(file.folderId);
            drawer.current?.close();
          }}
        >
          {isHandwritten(file) ? <PenLine size={16} aria-hidden /> : file.type === "side" ? <NotebookPen size={16} aria-hidden /> : <FileText size={16} aria-hidden />}
          <span>{file.title}{file.type === "side" && <small className="subtle"> · side note</small>}</span>
        </Link>
      </li>
    ));
  }

  function renderFolders(parent: string | null) {
    return folders.filter((folder) => (folder.parentId ?? null) === parent && (!(term || handwrittenOnly) || visibleFolders.has(folder.id))).map((folder) => {
      const expanded = Boolean(term) || !collapsed.has(folder.id);
      return (
        <li key={folder.id}>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="min-h-11 min-w-10 rounded-lg hover:bg-[color:var(--panel-strong)]"
              aria-label={`${expanded ? "Collapse" : "Expand"} ${folder.name}`}
              aria-expanded={expanded}
              disabled={Boolean(term)}
              onClick={() => setCollapsed((previous) => {
                const next = new Set(previous);
                if (expanded) next.add(folder.id);
                else next.delete(folder.id);
                return next;
              })}
            >
              <ChevronRight size={16} className={expanded ? "mx-auto rotate-90" : "mx-auto"} />
            </button>
            <button
              type="button"
              className="min-h-11 min-w-0 flex-1 break-words rounded-lg px-2 text-left hover:bg-[color:var(--panel-strong)] aria-pressed:bg-[color:var(--accent-soft)]"
              aria-pressed={folderId === folder.id}
              onClick={() => setSelected(folder.id)}
            >
              <Folder size={16} className="mr-2 inline" />{folder.name}
            </button>
          </div>
          {expanded && <ul className="ml-3 border-l border-[color:var(--border-soft)] pl-1">
            {renderFiles(folder.id)}
            {renderFolders(folder.id)}
          </ul>}
        </li>
      );
    });
  }

  async function update(input: object) {
    setStatus("");
    setBusy(true);
    try {
      const result = await requestReader(input, owner);
      router.refresh();
      return result;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  function library() {
    return (
      <div className="note-tree grid content-start gap-2 p-3 text-sm">
        <input type="search" aria-label="Filter notes and folders" placeholder="Filter notes and folders" value={search}
          className="min-h-11 w-full rounded-lg border border-[color:var(--border-soft)] px-2"
          onChange={(event) => setSearch(event.target.value)} />
        <button type="button" aria-pressed={handwrittenOnly} className="note-file"
          title="Show only handwritten notes" onClick={() => setHandwrittenOnly(!handwrittenOnly)}>
          <PenLine size={16} aria-hidden />Handwritten only
        </button>
        <button type="button" aria-pressed={folderId === null} className="note-file font-semibold"
          onClick={() => setSelected(null)}><Folder size={16} />Notes root</button>
        {term && !matches.length && !visibleFolders.size && <p className="subtle">No matches.</p>}
        <ul>{renderFiles(null)}{renderFolders(null)}</ul>
        <details>
          <summary className="note-file"><FolderPlus size={16} />New folder</summary>
          <form className="grid gap-2" onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const name = new FormData(form).get("name");
            const result = await update({ action: "create-folder", name, folderId });
            if (result) {
              form.reset();
              setSelected(result.id);
              setCollapsed((previous) => new Set([...previous].filter((id) => id !== folderId)));
            }
          }}>
            <input name="name" aria-label="Folder name" placeholder="Folder name" required maxLength={100}
              className="min-h-11 min-w-0 rounded-lg border border-[color:var(--border-soft)] px-2" />
            <button className="tool justify-self-start" disabled={busy}>Create folder</button>
          </form>
        </details>
        {current?.owned && (
          <form key={href(current) + current.folderId} className="flex flex-wrap gap-1" onSubmit={async (event) => {
            event.preventDefault();
            const destination = String(new FormData(event.currentTarget).get("destination") ?? "") || null;
            if (await update({ action: "move", id: current.id, type: current.type, folderId: destination })) {
              setSelected(destination);
              setStatus("Note moved.");
            }
          }}>
            <select name="destination" aria-label="Move note to" className="tool min-w-0 max-w-full"
              defaultValue={current.folderId ?? ""}>
              <option value="">Notes root</option>
              {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
            </select>
            <button className="tool" disabled={busy}>Move</button>
          </form>
        )}
        <p role="status" className="subtle">{status}</p>
      </div>
    );
  }

  return (
    <div className="note-studio" data-note-subject={activeSubject?.key ?? allStudySubjects} data-paper-palette={activeSubject?.icon}>
      <div className="note-strip">
        <Link className="note-exit" href={scopeHref(folderUrl(current?.folderId))} prefetch={false}
          aria-label="Back to notes" aria-description={folderPath(current?.folderId ?? null).reverse().map((f) => f.name).join(" / ") || "My folders"}
          title={current?.folderId ? "Back to " + (folderById.get(current.folderId)?.name ?? "notes") : "Back to notes"}>
          <ArrowLeft size={17} aria-hidden />
          <span className="max-sm:hidden">Back to notes</span><span className="sm:hidden">Notes</span>
        </Link>
        <button type="button" className="note-icon md:!hidden" aria-label="Folders" title="Open folders"
          aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
          <PanelLeft size={20} />
        </button>
        <button type="button" className="note-icon max-md:!hidden" aria-label="Folders"
          title="Toggle folders" aria-expanded={desktopOpen} aria-controls="notes-folders"
          onClick={() => setDesktopOpen((open) => !open)}>
          <PanelLeft size={20} />
        </button>
        {!tabs.length && <strong className="mr-auto pl-2">Notes</strong>}
          {tabs.length > 0 && (
            <nav aria-label="Open notes" className="note-tabs">
              {tabs.map(({ path, title }, index) => {
                const active = path === pathname;
                const close = () => setOpenTabs((previous) => ({
                  ...previous, paths: previous.paths.filter((item) => item !== path),
                }));
                const closeLabel = "Close " + title;
                return (
                  <div key={path} className="note-tab" data-active={active}>
                    <Link href={scopeHref(path)} ref={active ? activeTab : undefined} data-note-switch aria-current={active ? "page" : undefined}
                      title={title} className="flex min-h-11 min-w-0 items-center gap-2 pl-3 text-sm">
                      <FileText size={15} aria-hidden /> <span className="truncate">{title}</span>
                    </Link>
                    {active ? (
                      <Link href={scopeHref(tabs[index - 1]?.path ?? tabs[index + 1]?.path ?? folderUrl(current?.folderId))}
                        data-note-switch aria-label={closeLabel} title={closeLabel} className="grid size-11 place-items-center"
                        onNavigate={close}><X size={16} /></Link>
                    ) : (
                      <button type="button" aria-label={closeLabel} title={closeLabel} className="grid size-11 place-items-center"
                        onClick={close}><X size={16} /></button>
                    )}
                  </div>
                );
              })}
            </nav>
          )}
        <ReaderUpload admin={admin} owner={owner} folderId={folderId}
          folderName={folderId ? folderById.get(folderId)?.name : undefined} notes />
        <MiniFocus inline />
        <ThemeToggle compact />
        <button type="button" className="note-icon" aria-label="Study Atlas navigation"
          title="Home and other sections" popoverTarget="atlas-navigation">
          <Menu size={20} />
        </button>
      </div>
      <dialog ref={drawer} aria-label="Note folders"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(22rem,90vw)] max-w-none border-r border-[color:var(--border-soft)] bg-[color:var(--panel)] text-[color:var(--foreground)] backdrop:bg-black/40">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[color:var(--panel)] px-2 pt-2">
          <h2 className="font-semibold">Folders</h2>
          <button type="button" className="tool" aria-label="Close folders" title="Close folders" onClick={() => drawer.current?.close()}><X size={17} /></button>
        </div>
        {library()}
      </dialog>
      <div className="flex min-h-0 flex-1">
        <aside id="notes-folders" aria-label="Note folders"
          className={`w-64 shrink-0 overflow-auto border-r border-[color:var(--border-soft)] bg-[color:var(--panel)] ${desktopOpen ? "hidden md:block" : "hidden"}`}>
          {library()}
        </aside>
        <div className="note-document flex min-h-0 min-w-0 flex-1 flex-col">
          {children}
        </div>
      </div>
    </div>
  );
}
