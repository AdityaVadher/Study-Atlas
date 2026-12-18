"use client";
import "./reader-folio.css";
import { CornerUpLeft as BackToOrigin, BookOpen, Pencil, ChevronLeft, ChevronRight, NotebookPen, Link2, GripVertical, FilePlus2, Download } from "lucide-react";
import { annotatedPdf } from "./annotated-pdf";
import { PlacedClip } from "./placed-clip";
import { LinkedNotePane } from "./linked-note";
import { placeClip, type LinkedNote, type NewClip, type NoteClip } from "@/lib/note-clips";
import {
  isLayout, flowOf, groupOf, groupsFor, rememberBitmap, cachedBitmap, rememberInk,
  PagePreview, ViewMenu, cropClip, type ReaderLayout, type Rect, type PageAction,
} from "./reader-flow";
import { penButton } from "@/lib/pen-button";
import { useInkNavigation } from "./use-ink-navigation";
import { useLasso, pagePoint } from "./use-lasso";
import { InkBar, type Tool } from "./ink-bar";
import { PageMarks, readingKey } from "./reading-position";
import {
  defaults,
  loadTools,
  selectedInk,
  type Toolbox,
  type Shape, shapePoints, smoothInk, pressureWidth,
  paint,
  hitStroke,
  eraseSweep,
  type EraserMode,
} from "@/lib/ink-tools";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type RefObject } from "react";
import type { PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { noteBackgrounds, type NoteBackground, type Stroke } from "@/lib/reader-types";
import {
  combineInk,
  sameInk,
  type InkDraft,
  type InkSnapshot,
} from "@/lib/ink-draft";
import {
  ReaderConflict,
  ReaderRequestError,
  requestReader,
} from "./reader-controls";

type ClipRef = { id: string; page: number; rect: Rect };
/** The module's toolbar drives the linked note too. */
export type SharedTools = {
  tool: Tool; setTool: (tool: Tool) => void;
  styles: Toolbox; setStyles: (next: Toolbox) => void;
  eraserMode: EraserMode; setEraserMode: (mode: EraserMode) => void;
};
/** What the linked-note pane passes to its reader. */
export type NotePane = {
  tools: SharedTools;
  /** The module's page layout, so both sides scroll the same way. */
  layout: ReaderLayout;
  onBackground: (background: NoteBackground) => void;
  clips: NoteClip[];
  reveal?: { page: number; rect: Rect; key: number };
  onPage: (page: number) => void;
  onMove: (clip: string, page: number, rect: Rect) => void;
  onRemove: (clip: string) => void;
  onOpenSource: (clip: NoteClip) => void;
};
/** Clips placed on the pages of a handwritten note. */
type Placed = {
  clips: NoteClip[];
  onMove: (clip: string, page: number, rect: Rect) => void;
  onRemove: (clip: string) => void;
  onOpenSource: (clip: NoteClip) => void;
};
const penSeenKey = "study-atlas:pen-seen";
/** Whether this device has ever used an active pen (S Pen, Apple Pencil, USI and similar). */
function penSeen() {
  try { return localStorage.getItem(penSeenKey) === "1"; } catch { return false; }
}
function rememberPen() {
  try { if (localStorage.getItem(penSeenKey) !== "1") localStorage.setItem(penSeenKey, "1"); } catch { /* Fingers keep drawing. */ }
}
type Props = {
  owner: string;
  id: string;
  pages: number;
  start: number;
  question?: string;
  top?: number;
  fullHeight?: boolean;
  handwritten?: boolean;
  initialBackground?: NoteBackground;
  /** Set when this reader is the note beside a module. */
  pane?: NotePane;
  /** The document's title, used to name a downloaded copy. */
  title?: string;
};
/** Blank pages a reader may add after a PDF's own pages; the server allows the same. */
const extraPdfPages = 100;
export function Reader({ owner, id, pages: serverPages, start, question, top, fullHeight, handwritten, initialBackground, pane, title }: Props) {
  const router = useRouter();
  const [addedPages, setAddedPages] = useState(0);
  // Blank pages after a PDF: written ones sync from the server, empty ones stay on this device.
  const [extraPages, setExtraPages] = useState(0);
  const pages = handwritten ? Math.max(serverPages, addedPages) : serverPages + extraPages;
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(start);
  const [reading, setReading] = useState(false);
  const [returnPage, setReturnPage] = useState<number>();
  // Sequential page turns never overwrite the spot where a jump began.
  function jumpTo(next: number) {
    if (next === page) return;
    setReturnPage((origin) => origin ?? page);
    setPage(next);
  }
  function returnToOrigin() {
    if (returnPage === undefined) return;
    setPage(returnPage);
    setReturnPage(undefined);
  }
  const [ownEraserMode, setOwnEraserMode] = useState<EraserMode>("Stroke");
  const [ownTool, setOwnTool] = useState<Tool>("Pen");
  const [ownStyles, updateStyles] = useState<Toolbox>(defaults);
  const prefs = "study-atlas:brushes:" + owner;
  function setOwnStyles(next: Toolbox) {
    updateStyles(next);
    try {
      localStorage.setItem(prefs, JSON.stringify(next));
    } catch {
      /* In-memory presets remain usable. */
    }
  }
  const tools: SharedTools = pane?.tools ?? {
    tool: ownTool, setTool: setOwnTool, styles: ownStyles, setStyles: setOwnStyles,
    eraserMode: ownEraserMode, setEraserMode: setOwnEraserMode,
  };
  const { styles, setStyles, eraserMode, setEraserMode, setTool } = tools;
  // Clipping belongs to the module; in the note the Clip tool scrolls.
  const tool: Tool = pane && tools.tool === "Clip" ? "Scroll" : tools.tool;
  const zoomKey = "study-atlas:zoom:" + owner;
  // Fit-width (100%) stays the default, including on phones, until the reader picks another zoom.
  const [zoom, updateZoom] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(zoomKey));
      return saved >= 50 && saved <= 400 ? saved : 100;
    } catch { return 100; }
  });
  function setZoom(next: number) {
    updateZoom(next);
    try { localStorage.setItem(zoomKey, String(next)); } catch { /* Not saved. */ }
  }
  // Focus and the side note belong to the full-height Notes editor; layouts apply everywhere.
  const layoutKey = "study-atlas:reader-layout:" + owner;
  const [savedLayout, updateLayout] = useState<ReaderLayout>(() => {
    try {
      const saved = localStorage.getItem(layoutKey);
      return isLayout(saved) ? saved : "page";
    } catch { return "page"; }
  });
  const layout: ReaderLayout = pane ? pane.layout : savedLayout;
  function setLayout(next: ReaderLayout) {
    updateLayout(next);
    try { localStorage.setItem(layoutKey, next); } catch { /* Not saved. */ }
  }
  const [aspects, setAspects] = useState<number[]>();
  const memoryRef = useRef({ left: 0, top: 0, keep: false });
  const busyRef = useRef(false);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) return;
    const root = document.documentElement;
    root.dataset.readerFocus = "";
    const leave = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setFocus(false);
    };
    window.addEventListener("keydown", leave);
    return () => {
      delete root.dataset.readerFocus;
      window.removeEventListener("keydown", leave);
    };
  }, [focus]);
  const noteKey = "study-atlas:side-note-view:" + owner;
  const [note, updateNote] = useState<{ open: boolean; side: "left" | "right"; width: number }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(noteKey) ?? "null");
      if (saved && typeof saved.open === "boolean")
        return {
          open: saved.open, side: saved.side === "left" ? "left" : "right",
          width: Number.isFinite(saved.width) ? Math.min(80, Math.max(25, saved.width)) : 45,
        };
    } catch { /* Default below. */ }
    return { open: false, side: "right", width: 45 };
  });
  function setNote(next: typeof note) {
    updateNote(next);
    try { localStorage.setItem(noteKey, JSON.stringify(next)); } catch { /* Not saved. */ }
  }
  // Notes links a module's note with ?note=open.
  useEffect(() => {
    if (!fullHeight || pane || new URLSearchParams(window.location.search).get("note") !== "open") return;
    const frame = requestAnimationFrame(() => updateNote((current) => ({ ...current, open: true })));
    return () => cancelAnimationFrame(frame);
  }, [fullHeight, pane, id]);
  // The note beside this module: a real handwritten note, created on first open.
  const [linked, setLinked] = useState<LinkedNote>();
  const [linkError, setLinkError] = useState("");
  const [noteClips, setNoteClips] = useState<NoteClip[]>([]);
  const wantsNote = Boolean(fullHeight && !pane && !handwritten && note.open);
  useEffect(() => {
    if (!wantsNote || linked) return;
    let stopped = false;
    requestReader({ action: "side-open", id }, owner)
      .then(async ({ note: opened }: { note: LinkedNote }) => {
        const { clips }: { clips: NoteClip[] } = await requestReader({ action: "clips", id: opened.id }, owner);
        if (stopped) return;
        setLinked(opened);
        setNoteClips(clips);
        setLinkError("");
        window.dispatchEvent(new CustomEvent("study-atlas:open-tab", {
          detail: { path: "/study/notes/" + opened.id, title: opened.title },
        }));
      })
      .catch((error) => { if (!stopped) setLinkError(error instanceof Error ? error.message : "Could not open the note."); });
    return () => { stopped = true; };
  }, [wantsNote, linked, id, owner]);
  // Link badges on this module: clips taken from it, wherever they were placed.
  const [ownClips, setOwnClips] = useState<NoteClip[]>([]);
  useEffect(() => {
    if (!fullHeight || pane || handwritten || linked) return;
    let stopped = false;
    requestReader({ action: "clips", id }, owner)
      .then(({ clips }: { clips: NoteClip[] }) => { if (!stopped) setOwnClips(clips); })
      .catch(() => { /* Links appear once the note opens. */ });
    return () => { stopped = true; };
  }, [fullHeight, pane, handwritten, linked, id, owner]);
  const sourceClips = linked ? noteClips : ownClips;
  const links: ClipRef[] = sourceClips.flatMap((clip) =>
    clip.sourceId === id && clip.sourcePage && clip.sourceRect
      ? [{ id: clip.id, page: clip.sourcePage, rect: clip.sourceRect }] : []);
  const [flash, setFlash] = useState<{ page: number; rect: Rect; key: number }>();
  function openClip(target: number, rect: Rect) {
    if (busyRef.current && target !== page) return;
    setFlash({ page: target, rect, key: Date.now() });
    if (target !== page) {
      memoryRef.current.keep = false;
      jumpTo(target);
    }
  }
  // The note shows a clip when the module asks: a link badge was pressed.
  useEffect(() => {
    if (!pane?.reveal) return;
    const { page: target, rect } = pane.reveal;
    const frame = requestAnimationFrame(() => openClip(target, rect));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane?.reveal?.key]);
  useEffect(() => { pane?.onPage(page); }, [pane, page]);
  const [reveal, setReveal] = useState<NotePane["reveal"]>();
  const notePage = useRef(1);
  function showLinkedNote(clip: string) {
    setNote({ ...note, open: true });
    const placed = noteClips.find((item) => item.id === clip);
    if (placed) setReveal({ page: placed.page, rect: placed.rect, key: Date.now() });
  }
  async function placeInNote(clip: NewClip, notePageNumber: number, rect: Rect) {
    if (!linked) return;
    const clipId = crypto.randomUUID();
    const draft: NoteClip = {
      id: clipId, documentId: linked.id, page: notePageNumber, rect, src: clip.src,
      sourceId: id, sourcePage: clip.page, sourceRect: clip.rect,
    };
    setNoteClips((list) => [...list, draft]);
    try {
      const { clip: saved }: { clip: NoteClip } = await requestReader({
        action: "clip-add", id: linked.id, clip: clipId, page: notePageNumber, rect, data: clip.src,
        source: { id, page: clip.page, rect: clip.rect },
      }, owner);
      setNoteClips((list) => list.map((item) => (item.id === clipId ? { ...saved, src: item.src } : item)));
    } catch (error) {
      setNoteClips((list) => list.filter((item) => item.id !== clipId));
      setLinkError(error instanceof Error ? error.message : "The clip could not be saved.");
    }
  }
  /** Returns whether the clip landed: dropped on a note page, or added by button. */
  function sendClip(clip: NewClip, at?: { x: number; y: number }) {
    const target = at
      ? document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>(".reader-note [data-note-page]")
      : document.querySelector<HTMLElement>(".reader-note:not([hidden]) [data-note-page]");
    if (at && !target) return false;
    if (!note.open) setNote({ ...note, open: true });
    if (!linked) {
      pendingClip.current = clip;
      return true;
    }
    const box = target?.getBoundingClientRect() ?? new DOMRect(0, 0, 1000, 1414);
    const pageNumber = Number(target?.dataset.notePage) || notePage.current;
    void placeInNote(clip, pageNumber, placeClip(clip, box, at));
    return true;
  }
  // "Add to note" before the note has opened: place the clip once it is ready.
  const pendingClip = useRef<NewClip | null>(null);
  useEffect(() => {
    const clip = pendingClip.current;
    if (!linked || !clip) return;
    pendingClip.current = null;
    const frame = requestAnimationFrame(() => void placeInNote(clip, 1, placeClip(clip, new DOMRect(0, 0, 1000, 1414))));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);
  // A handwritten note opened on its own still shows its clips and links back to their source.
  const [ownPlaced, setOwnPlaced] = useState<NoteClip[]>([]);
  const standaloneNote = Boolean(handwritten && fullHeight && !pane);
  useEffect(() => {
    if (!standaloneNote) return;
    let stopped = false;
    requestReader({ action: "clips", id }, owner)
      .then(({ clips }: { clips: NoteClip[] }) => { if (!stopped) setOwnPlaced(clips.filter((clip) => clip.documentId === id)); })
      .catch(() => { /* The note stays writable without its clips. */ });
    return () => { stopped = true; };
  }, [standaloneNote, id, owner]);
  const placed: Placed | undefined = pane ?? (standaloneNote ? {
    clips: ownPlaced,
    onMove: (clip, pageNumber, rect) => {
      setOwnPlaced((list) => list.map((item) => (item.id === clip ? { ...item, page: pageNumber, rect } : item)));
      requestReader({ action: "clip-update", id, clip, page: pageNumber, rect }, owner).catch(() => { /* Reload restores it. */ });
    },
    onRemove: (clip) => {
      setOwnPlaced((list) => list.filter((item) => item.id !== clip));
      requestReader({ action: "clip-delete", id, clip }, owner).catch(() => { /* Reload restores it. */ });
    },
    onOpenSource: (clip) => {
      if (clip.sourceId) router.push(`/study/notes/${clip.sourceId}?page=${clip.sourcePage ?? 1}`);
    },
  } : undefined);
  async function addPdfPage() {
    if (extraPages >= extraPdfPages) throw new Error("No more pages can be added to this PDF.");
    const next = extraPages + 1;
    setExtraPages(next);
    try { localStorage.setItem("study-atlas:extra-pages:" + owner + ":" + id, String(next)); } catch { /* Written pages still sync. */ }
    memoryRef.current.keep = false;
    setPage(serverPages + next);
  }
  // Full screen for the library reader; phones without the Fullscreen API get a fixed overlay.
  const screenRef = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<"off" | "native" | "overlay">("off");
  useEffect(() => {
    const sync = () => setScreen((current) =>
      document.fullscreenElement && document.fullscreenElement === screenRef.current ? "native" : current === "native" ? "off" : current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (screen !== "overlay") return;
    const root = document.documentElement;
    root.dataset.readerScreen = "";
    const leave = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setScreen("off");
    };
    window.addEventListener("keydown", leave);
    return () => {
      delete root.dataset.readerScreen;
      window.removeEventListener("keydown", leave);
    };
  }, [screen]);
  function toggleScreen() {
    if (screen === "native") return void document.exitFullscreen().catch(() => setScreen("off"));
    if (screen === "overlay") return setScreen("off");
    const element = screenRef.current;
    if (element && document.fullscreenEnabled && element.requestFullscreen)
      element.requestFullscreen().catch(() => setScreen("overlay"));
    else setScreen("overlay");
  }
  async function addPage() {
    const { pages: next }: { pages: number } = await requestReader({ action: "add-page", id }, owner);
    setAddedPages(next);
    memoryRef.current.keep = false;
    setPage(next);
    router.refresh();
  }
  function updatePlaced(clip: string, pageNumber: number, rect: Rect) {
    if (!linked) return;
    setNoteClips((list) => list.map((item) => (item.id === clip ? { ...item, page: pageNumber, rect } : item)));
    requestReader({ action: "clip-update", id: linked.id, clip, page: pageNumber, rect }, owner)
      .catch((error) => setLinkError(error instanceof Error ? error.message : "The clip could not be moved."));
  }
  function removePlaced(clip: string) {
    if (!linked) return;
    setNoteClips((list) => list.filter((item) => item.id !== clip));
    requestReader({ action: "clip-delete", id: linked.id, clip }, owner)
      .catch((error) => setLinkError(error instanceof Error ? error.message : "The clip could not be removed."));
  }
  function openSource(clip: NoteClip) {
    if (clip.sourceId === id && clip.sourcePage && clip.sourceRect) openClip(clip.sourcePage, clip.sourceRect);
    else if (clip.sourceId) router.push(`/study/notes/${clip.sourceId}?page=${clip.sourcePage ?? 1}`);
  }
  useEffect(() => {
    if (handwritten) return;
    let stopped = false,
      document: PDFDocumentProxy | undefined;
    async function open() {
      const modulePath = "/pdf.min.mjs";
      const [api, { url, extra }] = await Promise.all([
        import(
          /* webpackIgnore: true */ /* turbopackIgnore: true */ modulePath
        ) as Promise<typeof import("pdfjs-dist")>,
        requestReader({ action: "open", id }, owner),
      ]);
      api.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      document = await api.getDocument({
        url,
        isEvalSupported: false,
        disableRange: true,
        disableStream: true,
      }).promise;
      if (stopped) return document.destroy();
      let more = Number(extra) || 0;
      try { more = Math.max(more, Number(localStorage.getItem("study-atlas:extra-pages:" + owner + ":" + id)) || 0); } catch { /* Server count stands. */ }
      more = Math.min(extraPdfPages, Math.max(0, Math.floor(more)));
      setExtraPages(more);
      // Explicit question and page links take precedence over draft recovery.
      if (
        !question &&
        !new URLSearchParams(window.location.search).has("page")
      ) {
        try {
          const prefix = "study-atlas:ink:" + owner + ":" + id + ":";
          const draftKey = Object.keys(localStorage).find((key) =>
            key.startsWith(prefix),
          );
          const pendingPage = Number(
            draftKey?.slice(prefix.length) ??
              localStorage.getItem(readingKey(owner, id)),
          );
          if (
            Number.isInteger(pendingPage) &&
            pendingPage >= 1 &&
            pendingPage <= serverPages + more
          )
            setPage(pendingPage);
        } catch {
          /* The requested page still opens when storage is disabled. */
        }
      }
      setPdf(document);
    }
    open().catch(() =>
      setError("Could not open this PDF. Reload to try again."),
    );
    return () => {
      stopped = true;
      void document?.destroy();
    };
  }, [id, owner, serverPages, question, prefs, handwritten]);
  useEffect(() => {
    if (!pdf || layout === "page") return;
    let stopped = false;
    (async () => {
      const list: number[] = [];
      for (let n = 1; n <= pdf.numPages && !stopped; n++) {
        const size = (await pdf.getPage(n)).getViewport({ scale: 1 });
        list.push(size.width / size.height);
      }
      if (!stopped) setAspects(list);
    })().catch(() => { /* First-page proportions stay in use. */ });
    return () => { stopped = true; };
  }, [pdf, layout]);
  useEffect(() => {
    if (pane) return;
    const frame = requestAnimationFrame(() => updateStyles(loadTools(prefs)));
    return () => cancelAnimationFrame(frame);
  }, [prefs, pane]);
  if (!pdf && !handwritten) return <p role="status">{error || "Opening PDF…"}</p>;
  const reader = (
    <Page
      key={page}
      {...{
        pdf,
        owner,
        id,
        page,
        pages,
        setPage,
        jumpTo,
        returnPage,
        returnToOrigin,
        reading,
        setReading,
        tool: reading ? "Scroll" : tool,
        pane,
        placed,
        addPage: handwritten && fullHeight ? addPage : pdf && !pane ? addPdfPage : undefined,
        screen: fullHeight || pane ? undefined : { on: screen !== "off", toggle: toggleScreen },
        title,
        setTool,
        eraserMode,
        setEraserMode,
        styles,
        setStyles,
        zoom,
        setZoom,
        layout,
        setLayout,
        aspects,
        memoryRef,
        busyRef,
        focus,
        setFocus,
        sendClip,
        showLinkedNote,
      }}
      noteOpen={note.open}
      toggleNote={() => setNote({ ...note, open: !note.open })}
      clips={links.filter((clip) => clip.page === page)}
      flash={flash?.page === page ? flash : undefined}
      question={page === start ? question : undefined}
      top={top}
      fullHeight={fullHeight}
      initialBackground={initialBackground ?? "blank"}
    />
  );
  // Notes beside a module belong to PDFs; a handwritten note is already a note.
  if (pane || (handwritten && fullHeight)) return reader;
  if (!fullHeight)
    return <div ref={screenRef} className="reader-screen" data-screen={screen === "overlay" || undefined}>{reader}</div>;
  return (
    <div className="reader-frame" data-focus={focus || undefined}
      style={{ "--note-width": note.width + "%" } as React.CSSProperties}>
      {reader}
      <div className="reader-note" hidden={!note.open} data-side={note.side}
        style={{ order: note.side === "left" ? -1 : 1 }}>
        <LinkedNotePane owner={owner} note={linked} error={linkError} side={note.side}
          tools={tools} layout={layout} clips={noteClips} reveal={reveal}
          onBackground={(background) => setLinked((current) => (current ? { ...current, background } : current))}
          onPage={(n) => { notePage.current = n; }}
          onRename={(title) => setLinked((current) => (current ? { ...current, title } : current))}
          onSide={(side) => setNote({ ...note, side })}
          onWidth={(width) => setNote({ ...note, width })}
          onClose={() => setNote({ ...note, open: false })}
          onMove={updatePlaced} onRemove={removePlaced} onOpenSource={openSource} />
      </div>
    </div>
  );
}

function Page({
  pdf,
  owner,
  id,
  page,
  pages,
  setPage,
  jumpTo,
  returnPage,
  returnToOrigin,
  reading,
  setReading,
  tool,
  setTool,
  eraserMode,
  setEraserMode,
  styles,
  setStyles,
  zoom,
  setZoom,
  layout,
  setLayout,
  aspects,
  memoryRef,
  busyRef,
  focus,
  setFocus,
  sendClip,
  showLinkedNote,
  noteOpen,
  toggleNote,
  clips,
  pane,
  placed,
  addPage,
  screen,
  title,
  flash,
  question,
  top,
  fullHeight,
  initialBackground,
}: {
  pdf?: PDFDocumentProxy;
  owner: string;
  id: string;
  page: number;
  pages: number;
  setPage: (n: number) => void;
  jumpTo: (n: number) => void;
  returnPage?: number;
  returnToOrigin: () => void;
  reading: boolean;
  setReading: (reading: boolean) => void;
  tool: Tool;
  styles: Toolbox;
  setStyles: (next: Toolbox) => void;
  setTool: (t: Tool) => void;
  eraserMode: EraserMode;
  setEraserMode: (mode: EraserMode) => void;
  zoom: number;
  setZoom: (n: number) => void;
  layout: ReaderLayout;
  setLayout: (layout: ReaderLayout) => void;
  aspects?: number[];
  memoryRef: RefObject<{ left: number; top: number; keep: boolean }>;
  busyRef: RefObject<boolean>;
  focus: boolean;
  setFocus: (focus: boolean) => void;
  sendClip: (clip: NewClip, at?: { x: number; y: number }) => boolean;
  showLinkedNote: (clip: string) => void;
  noteOpen: boolean;
  toggleNote: () => void;
  clips: ClipRef[];
  pane?: NotePane;
  placed?: Placed;
  addPage?: () => Promise<void>;
  /** Full screen for the library reader. */
  screen?: { on: boolean; toggle: () => void };
  title?: string;
  flash?: { rect: Rect; key: number };
  question?: string;
  top?: number;
  fullHeight?: boolean;
  initialBackground: NoteBackground;
}) {
  const [backgroundRefreshing, refreshBackground] = useTransition();
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [backgroundError, setBackgroundError] = useState("");
  async function changeBackground(next: NoteBackground) {
    setBackgroundBusy(true);
    setBackgroundError("");
    try {
      await requestReader({ action: "background", id, background: next }, owner);
      pane?.onBackground(next);
      refreshBackground(() => router.refresh());
    } catch (error) {
      setBackgroundError(error instanceof Error ? error.message : "Background could not be saved.");
    } finally {
      setBackgroundBusy(false);
    }
  }
  const pan = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const navigation = useInkNavigation(viewportRef, zoom, setZoom);
  const [shape, setShape] = useState<Shape>("Freehand");
  const touchEdit = useRef<number | null>(null);
  const history = useRef<{ past: Stroke[][]; future: Stroke[][] }>({
    past: [],
    future: [],
  });
  const brush = tool === "Pen" || tool === "Highlight" ? tool : null;
  const canvas = useRef<HTMLCanvasElement>(null);
  // Pages added after a PDF's own pages are blank paper.
  const sheetPdf = pdf && page <= pdf.numPages ? pdf : undefined;
  const sheetOf = (n: number) => (pdf && n <= pdf.numPages ? pdf : undefined);
  const marker = useRef<HTMLDivElement>(null);
  const draft = useRef<SVGPolylineElement>(null);
  const writing = useRef<{ pointer: number; stroke: Stroke; origin: [number,number]; pressure: number; samples: number } | null>(null);
  const erasing = useRef<{
    pointer: number;
    last: [number, number];
    value: Stroke[];
  } | null>(null);
  const [preview, setPreview] = useState<Stroke[] | null>(null);
  const [lines, setLines] = useState<Stroke[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("Loading page…");
  const [drawing, setDrawing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const latest = useRef<Stroke[]>([]);
  const baseInk = useRef<InkSnapshot>({ value: [], revision: null });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<false | "retry" | "blocked">(false);
  const [conflictBase, setConflictBase] = useState<InkSnapshot>({
    value: [],
    revision: null,
  });
  const [conflict, setConflict] = useState<InkSnapshot | null>(null);
  const [backedUp, setBackedUp] = useState(true);
  const storageKey = "study-atlas:ink:" + owner + ":" + id + ":" + page;
  const stored = useRef<string | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const router = useRouter();

  const backUp = useCallback(
    (value: Stroke[]) => {
      try {
        const draft = JSON.stringify({ base: baseInk.current, value });
        localStorage.setItem(storageKey, draft);
        stored.current = draft;
        setBackedUp(true);
      } catch {
        setBackedUp(false);
      }
    },
    [storageKey, setBackedUp],
  );

  const accept = useCallback(
    (snapshot: InkSnapshot) => {
      baseInk.current = snapshot;
      latest.current = snapshot.value;
      setLines(snapshot.value);
      setDirty(false);
      setFailed(false);
      setConflict(null);
      setMessage("Saved");
      try {
        if (
          stored.current &&
          localStorage.getItem(storageKey) === stored.current
        )
          localStorage.removeItem(storageKey);
      } catch {
        /* Server has acknowledged this page. */
      }
      stored.current = null;
      setBackedUp(true);
    },
    [storageKey, setLines, setDirty, setFailed, setConflict, setMessage, setBackedUp],
  );

  useEffect(() => {
    let stopped = false;
    const output = canvas.current;
    async function load() {
      const held = cachedBitmap(id + ":" + page);
      if (held && output && sheetPdf) {
        output.width = held.width;
        output.height = held.height;
        output.getContext("2d")!.drawImage(held, 0, 0);
      }
      const [sheet, data] = await Promise.all([
        sheetPdf?.getPage(page),
        requestReader({ action: "load", id, page }, owner),
      ]);
      if (stopped) return;
      if (sheet && output) {
        const base = sheet.getViewport({ scale: 1 });
        const viewport = sheet.getViewport({
          scale: Math.min(2000 / base.width, 3500 / base.height),
        });
        const buffer = document.createElement("canvas");
        buffer.width = viewport.width;
        buffer.height = viewport.height;
        await sheet.render({ canvas: buffer, viewport }).promise;
        if (stopped) return;
        output.width = buffer.width;
        output.height = buffer.height;
        output.getContext("2d")!.drawImage(buffer, 0, 0);
        rememberBitmap(id + ":" + page, buffer);
      }
      let draft: InkDraft | undefined;
      try {
        stored.current = localStorage.getItem(storageKey);
        if (stored.current) draft = JSON.parse(stored.current);
      } catch {
        /* Loading the server copy still works without browser storage. */
      }
      if (draft && !sameInk(draft.value, data.value)) {
        baseInk.current = draft.base;
        latest.current = draft.value;
        setLines(draft.value);
        setDirty(true);
        setMessage("Recovered local edits");
        if (data.revision !== draft.base.revision) {
          setConflictBase(draft.base);
          setConflict(data);
        }
      } else accept(data);
      setReady(true);
      requestAnimationFrame(() =>
        marker.current?.scrollIntoView({ block: "center" }),
      );
    }
    load().catch(() => {
      if (!stopped) setMessage("Page unavailable. Reload to retry.");
    });
    return () => {
      stopped = true;
    };
  }, [sheetPdf, id, page, owner, storageKey, accept]);

  useEffect(() => {
    if (!dirty && !drawing) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function guard(event: Event) {
      if (event.type === "click") {
        const link = event.target instanceof Element && event.target.closest("a[href]");
        if (!link || (link.hasAttribute("data-note-switch") && backedUp && !drawing && !saving)) return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (!failed) setMessage("Finish saving this page before leaving.");
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    document.addEventListener("submit", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
      document.removeEventListener("submit", guard, true);
    };
  }, [dirty, drawing, failed, backedUp, saving]);

  useEffect(() => {
    if (failed !== "retry" || conflict) return;
    const retry = () => setFailed(false);
    const timer = window.setTimeout(retry, 15000);
    window.addEventListener("online", retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
    };
  }, [failed, conflict]);

  useEffect(() => {
    if (!dirty || saving || failed || conflict) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      setMessage("Saving…");
      try {
        const saved = await requestReader(
          {
            action: "save",
            id,
            page,
            revision: baseInk.current.revision,
            value: lines,
          },
          owner,
        );
        if (!mounted.current) return;
        const snapshot = { revision: saved.revision, value: lines };
        if (latest.current === lines) accept(snapshot);
        else {
          baseInk.current = snapshot;
          backUp(latest.current);
        }
      } catch (e) {
        if (!mounted.current) return;
        if (e instanceof ReaderConflict) {
          if (sameInk(latest.current, e.cloud.value)) accept(e.cloud);
          else {
            setConflictBase(baseInk.current);
            setConflict(e.cloud);
          }
        } else {
          const blocked =
            e instanceof ReaderRequestError &&
            [400, 401, 403, 404, 413].includes(e.status);
          if (blocked) {
            setFailed("blocked");
            setMessage(e.message);
            return;
          }
          setFailed("retry");
          setMessage("Save pending. Retrying automatically.");
        }
      } finally {
        if (mounted.current) setSaving(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [dirty, lines, id, page, owner, saving, failed, conflict, accept, backUp]);

  const edit = useCallback(
    (next: Stroke[]) => {
      latest.current = next;
      backUp(next);
      setDirty(true);
      setFailed(false);
      setMessage("Unsaved");
      setLines(next);
    },
    [backUp, setDirty, setFailed, setMessage, setLines],
  );

  const [canRedo, setCanRedo] = useState(false);
  const [hasPast, setHasPast] = useState(false);
  const record = useCallback(
    (next: Stroke[]) => {
      setCanRedo(false);
      history.current.past.push(latest.current);
      if (history.current.past.length > 100) history.current.past.shift();
      history.current.future = [];
      setHasPast(true);
      edit(next);
    },
    [edit],
  );
  const lasso = useLasso(lines, record, drawing || !!conflict);
  useEffect(() => rememberInk(id + ":" + page, lines), [id, page, lines]);
  const unsaved = dirty || drawing || saving || Boolean(conflict);
  const locked = unsaved || !ready;
  useEffect(() => { busyRef.current = unsaved; }, [busyRef, unsaved]);
  const flow = flowOf(layout);
  const continuous = flow.scroll !== "page";
  const aspect = (n: number) => aspects?.[n - 1] ?? aspects?.at(-1) ?? 1 / 1.414;
  // Scrolling layouts: keep the view still when the editable page follows the scroll,
  // and bring the page into view after a jump or a layout change.
  useLayoutEffect(() => {
    const view = viewportRef.current;
    const slot = view?.querySelector<HTMLElement>("[data-active-page]");
    if (!view || !slot || !continuous) return;
    if (memoryRef.current.keep) view.scrollTo(memoryRef.current.left, memoryRef.current.top);
    else {
      const a = slot.getBoundingClientRect(), b = view.getBoundingClientRect();
      if (flow.scroll === "horizontal") view.scrollBy(a.left - b.left - 16, 0);
      else view.scrollBy(0, a.top - b.top - 16);
    }
    memoryRef.current.keep = false;
  }, [continuous, flow.scroll, layout, memoryRef]);
  const settle = useRef<number | undefined>(undefined);
  const followView = useCallback(() => {
    const view = viewportRef.current;
    if (!view || !continuous || busyRef.current) return;
    const b = view.getBoundingClientRect();
    let best = page, most = 0, current = 0;
    view.querySelectorAll<HTMLElement>("[data-page]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const area = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)) *
        Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
      const n = Number(el.dataset.page);
      if (n === page) current = area;
      if (area > most) { most = area; best = n; }
    });
    if (best !== page && current < most - 1) {
      memoryRef.current = { left: view.scrollLeft, top: view.scrollTop, keep: true };
      setPage(best);
    }
  }, [continuous, busyRef, page, memoryRef, setPage]);
  useEffect(() => {
    if (locked || !continuous) return;
    const timer = window.setTimeout(followView, 160);
    return () => clearTimeout(timer);
  }, [locked, continuous, followView]);
  function trackScroll() {
    const view = viewportRef.current;
    if (!view || !continuous) return;
    memoryRef.current.left = view.scrollLeft;
    memoryRef.current.top = view.scrollTop;
    clearTimeout(settle.current);
    settle.current = window.setTimeout(followView, 140);
  }
  useEffect(() => () => clearTimeout(settle.current), []);
  function activate(n: number) {
    const view = viewportRef.current;
    if (busyRef.current || !view) return;
    memoryRef.current = { left: view.scrollLeft, top: view.scrollTop, keep: true };
    setPage(n);
  }
  // Rectangle clips: drag a box, then drag the box into the side note.
  const ink = useRef<SVGSVGElement>(null);
  const clipping = useRef<{ pointer: number; origin: [number, number] } | null>(null);
  const [clipBox, setClipBox] = useState<Rect | null>(null);
  const [clip, setClip] = useState<NewClip | null>(null);
  const ghost = useRef<{ pointer: number; image: HTMLImageElement } | null>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ready && flash) flashRef.current?.scrollIntoView({ block: "center", inline: "center" });
  }, [ready, flash]);
  function box(a: [number, number], b: [number, number]): Rect {
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
  }
  async function takeClip(rect: Rect) {
    if (!ink.current) return;
    try {
      const image = await cropClip(canvas.current, ink.current, rect);
      if (mounted.current) setClip({ ...image, page, rect });
    } catch {
      if (mounted.current) setMessage("Could not clip this area.");
    }
  }
  function dropClip(e: PointerEvent<HTMLDivElement>, end: boolean) {
    const held = ghost.current;
    if (!held || held.pointer !== e.pointerId) return;
    held.image.style.translate = `${e.clientX + 10}px ${e.clientY + 10}px`;
    if (!end) return;
    held.image.remove();
    ghost.current = null;
    if (e.type === "pointerup" && clip && sendClip(clip, { x: e.clientX, y: e.clientY })) {
      setClip(null);
      setClipBox(null);
    }
  }
  const { select } = lasso;
  const restore = useCallback(
    (redo: boolean) => {
      const { past, future } = history.current;
      const current = latest.current;
      const next = redo
        ? future.pop()
        : (past.pop() ?? (current.length ? current.slice(0, -1) : undefined));
      if (!next) return;
      select([]);
      (redo ? past : future).push(current);
      setHasPast(past.length > 0);
      setCanRedo(future.length > 0);
      edit(next);
    },
    [edit, select],
  );
  function resolveConflict(cloud: InkSnapshot) {
    select([]);
    const merged = combineInk(
      { base: baseInk.current, value: latest.current },
      cloud,
    );
    if (
      !merged &&
      !window.confirm(
        "Replace the other device’s annotations on this page with this copy?",
      )
    )
      return;
    history.current = { past: [], future: [] };
    setCanRedo(false);
    setHasPast(false);
    baseInk.current = cloud;
    setConflict(null);
    edit(merged ?? latest.current);
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        !ready ||
        conflict ||
        e.defaultPrevented ||
        drawing ||
        writing.current ||
        erasing.current ||
        e.repeat ||
        e.isComposing ||
        e.altKey ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          e.target.closest("input,textarea,select"))
      )
        return;
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if ((key === "z" || key === "y") && !saving && !reading) {
          e.preventDefault();
          restore(key === "y" || e.shiftKey);
        }
        return;
      }
      if (dirty || zoom > 100 || e.shiftKey) return;
      const next =
        page + (e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0);
      if (next !== page && next >= 1 && next <= pages) {
        e.preventDefault();
        setPage(next);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    ready,
    saving,
    failed,
    lines,
    dirty,
    drawing,
    zoom,
    page,
    pages,
    setPage,
    conflict,
    restore,
    reading,
  ]);
  // A barrel click may arrive during hover, without a tip touching the page.
  const hoverPointer = useRef<number | null>(null);
  const barrelPointer = useRef<number | null>(null);
  // A barrel click cycles the pen colours; holding the barrel erases until it is let go.
  const barrelHold = useRef<{ timer: number; erasing: { restore: Tool } | null } | null>(null);
  const restoreAfterErase = useRef<Tool | null>(null);
  function cyclePen() {
    if (reading || !ready || conflict || drawing || writing.current || erasing.current || pan.current) return;
    select([]);
    setShape("Freehand");
    const colour = tool === "Pen" ? (styles.Pen.colour + 1) % styles.Pen.colours.length : styles.Pen.colour;
    setStyles({ ...styles, Pen: { ...styles.Pen, colour } });
    setTool("Pen");
  }
  function releaseBarrel() {
    const hold = barrelHold.current;
    barrelHold.current = null;
    if (!hold) return;
    window.clearTimeout(hold.timer);
    if (!hold.erasing) return cyclePen();
    // Finish an erase still under the tip before handing the pen back.
    if (erasing.current) restoreAfterErase.current = hold.erasing.restore;
    else setTool(hold.erasing.restore);
  }
  function beginErase(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const point: [number, number] = [e.clientX - rect.left, e.clientY - rect.top];
    let value = latest.current;
    if (eraserMode === "Stroke") {
      const index = hitStroke(value, ...point, rect.width, rect.height);
      if (index >= 0) value = value.filter((_, i) => i !== index);
    } else {
      value = eraseSweep(value, point, point, rect.width, rect.height, eraserMode);
    }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or ended pointer. */ }
    erasing.current = { pointer: e.pointerId, last: point, value };
    setDrawing(true);
    setPreview(value);
  }
  function barrelClick(e: PointerEvent<SVGSVGElement>) {
    if (reading) return false;
    // Holding the barrel to erase: any contact erases, whatever buttons the pen reports,
    // and the hold ends once the pen hovers with no button down or leaves the page.
    if (barrelHold.current?.erasing && e.pointerType === "pen") {
      penButton(e, hoverPointer);
      // With the barrel already down, the tip arrives as a chorded move (button 0), not a pointerdown.
      if (e.type === "pointermove" && e.button === 0) {
        if ((e.buttons & 1) !== 0) {
          if (!erasing.current && ready && !conflict && !writing.current) beginErase(e);
        } else if (erasing.current) finish(e, true);
        return false;
      }
      if (e.type === "pointerdown" || e.type === "pointerup" || erasing.current) return false;
      if (e.type === "pointerleave" || (e.type === "pointermove" && (e.buttons & 3) === 0)) {
        barrelPointer.current = null;
        releaseBarrel();
      }
      return false;
    }
    const pressed = penButton(e, hoverPointer);
    const held = barrelPointer.current === e.pointerId;
    if (pressed && !held && e.type !== "pointerup") {
      const restore = tool;
      barrelHold.current = {
        erasing: null,
        timer: window.setTimeout(() => {
          const hold = barrelHold.current;
          if (!hold || writing.current || pan.current) return;
          select([]);
          hold.erasing = { restore };
          setTool("Eraser");
        }, 450),
      };
    }
    const tipLiftedWhileHeld = e.type === "pointerup" && (e.buttons & 2) !== 0 && Boolean(barrelHold.current?.erasing);
    if (pressed && e.type !== "pointerup") barrelPointer.current = e.pointerId;
    else if (tipLiftedWhileHeld) return false;
    else if (held || pressed) {
      barrelPointer.current = null;
      if (held) releaseBarrel();
      else cyclePen();
    }
    // While the barrel is held to erase, a tip on the page erases.
    if (pressed && barrelHold.current?.erasing && (e.buttons & 1) !== 0) return false;
    if (pressed) e.preventDefault();
    return pressed;
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (lasso.update(e)) return;
    const cut = clipping.current;
    if (cut) {
      if (cut.pointer === e.pointerId) setClipBox(box(cut.origin, pagePoint(e)));
      return;
    }
    const erase = erasing.current;
    if (erase) {
      if (erase.pointer !== e.pointerId) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const point: [number, number] = [e.clientX - rect.left, e.clientY - rect.top];
      if (point[0] === erase.last[0] && point[1] === erase.last[1]) return;
      erase.value = eraseSweep(erase.value, erase.last, point, rect.width, rect.height, eraserMode);
      erase.last = point;
      setPreview(erase.value);
      return;
    }
    const drag = pan.current;
    if (drag && drag.pointer === e.pointerId && viewportRef.current) {
      const container = viewportRef.current;
      const before = container.scrollTop;
      container.scrollBy(drag.x - e.clientX, drag.y - e.clientY);
      const remaining = drag.y - e.clientY - (container.scrollTop - before);
      if (!fullHeight && Math.abs(remaining) > 1) window.scrollBy(0, remaining);
      drag.x = e.clientX;
      drag.y = e.clientY;
      return;
    }
    const active = writing.current;
    if (!active || e.pointerId !== active.pointer) return;
    const [x,y] = pagePoint(e);
    const stroke = active.stroke;
    if (stroke.tool === "Pen" && shape !== "Freehand") {
      stroke.points = shapePoints(shape, active.origin, [x,y]);
      draft.current!.setAttribute("points", stroke.points.map(([u,v]) => u*1000+","+v*1000).join(" "));
      return;
    }
    if (stroke.tool === "Pen" && e.pointerType === "pen" && styles.Pen.pressure !== false && e.pressure > 0) {
      active.pressure += e.pressure;
      active.samples++;
      stroke.width = pressureWidth(selectedInk(styles.Pen).width, active.pressure / active.samples);
      draft.current!.style.strokeWidth = String(stroke.width);
    }
    const last = stroke.points.at(-1);
    if (last && last[0] === x && last[1] === y) return;
    stroke.points.push([x, y]);
    if (stroke.tool === "Pen" && styles.Pen.smoothing !== false && stroke.points.length >= 3) {
      const [sx,sy] = smoothInk(stroke.points.slice(-3))[1];
      const previous = draft.current!.points.getItem(stroke.points.length-2);
      previous.x = sx*1000;
      previous.y = sy*1000;
    }
    const point = e.currentTarget.createSVGPoint();
    point.x = x * 1000;
    point.y = y * 1000;
    draft.current!.points.appendItem(point);
  }
  function cancelTouch() {
    pan.current = null;
    if (touchEdit.current === null) return;
    touchEdit.current = null;
    writing.current = null;
    erasing.current = null;
    draft.current!.points.clear();
    setPreview(null);
    lasso.cancel();
    clipping.current = null;
    setClipBox(null);
    setDrawing(false);
  }
  /** `lifted`: the tip left the page while the pen stayed active (a chorded release). */
  function finish(e: PointerEvent<SVGSVGElement>, lifted = false) {
    const ended = lifted || e.type === "pointerup";
    if (!lifted) {
      navigation.end(e);
      if (touchEdit.current === e.pointerId) touchEdit.current = null;
      barrelClick(e);
    }
    if (lasso.update(e, true)) { setDrawing(false); return; }
    const cut = clipping.current;
    if (cut && cut.pointer === e.pointerId) {
      clipping.current = null;
      setDrawing(false);
      const rect = box(cut.origin, pagePoint(e));
      const { width, height } = e.currentTarget.getBoundingClientRect();
      if (e.type !== "pointerup" || rect[2] * width < 12 || rect[3] * height < 12) setClipBox(null);
      else {
        setClipBox(rect);
        void takeClip(rect);
      }
      return;
    }
    if (pan.current?.pointer === e.pointerId) pan.current = null;
    const erase = erasing.current;
    if (erase && erase.pointer === e.pointerId) {
      if (ended) move(e);
      erasing.current = null;
      setDrawing(false);
      setPreview(null);
      if (restoreAfterErase.current) {
        setTool(restoreAfterErase.current);
        restoreAfterErase.current = null;
      }
      if (ended && erase.value !== latest.current) {
        record(erase.value);
      }
      return;
    }
    const active = writing.current;
    if (!active || active.pointer !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    if (active.stroke.points.length === 1)
      active.stroke.points.push(active.stroke.points[0]);
    writing.current = null;
    setDrawing(false);
    draft.current!.points.clear();
    draft.current!.style.removeProperty("stroke-width");
    if (e.type !== "pointerup" && e.pointerType === "touch") return;
    if (active.stroke.tool === "Pen" && shape === "Freehand" && styles.Pen.smoothing !== false)
      active.stroke.points = smoothInk(active.stroke.points);
    record([...latest.current, active.stroke]);
  }
  function surface(sized: boolean) {
    return (
      <>
        {sheetPdf
          ? <canvas ref={canvas} className={sized ? "absolute inset-0 size-full" : "block w-full"} />
          : <div className={sized ? "note-paper absolute inset-0" : "note-paper aspect-[1/1.414] w-full"} data-background={initialBackground} />
        }
        {question && (
          <div
            ref={marker}
            className="pointer-events-none absolute w-full border-t-2 border-[var(--highlight)]"
            style={{ top: top + "%" }}
          >
            <span className="bg-[var(--highlight)] text-[var(--on-action)] px-2 rounded-b">
              {question}
            </span>
          </div>
        )}
        <svg
          ref={ink}
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ touchAction: tool === "Scroll" ? "auto" : "none" }}
          onContextMenu={(event) => {
            if ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "pen") {
              event.preventDefault();
            }
          }}
          onPointerDown={(e) => {
            const replacingTouch = e.pointerType === "pen" && touchEdit.current !== null;
            if (e.pointerType === "pen") rememberPen();
            navigation.pen(e);
            if (e.pointerType === "pen") cancelTouch();
            if (barrelClick(e)) return;
            const holdErase = e.pointerType === "pen" && Boolean(barrelHold.current?.erasing);
            if (e.button !== 0 && e.button !== 5 && !holdErase) return;
            if (!ready || conflict || tool === "Scroll") return;
            if (drawing && touchEdit.current === null && !replacingTouch) return;
            const gesture = navigation.start(e);
            if (gesture === "ignore") return;
            if (gesture === "pinch") { cancelTouch(); return; }
            if (writing.current || erasing.current || (drawing && !replacingTouch)) return;
            // Fingers pan on PDFs once this device has used an active pen; passive styluses
            // and fingers draw otherwise. "Ignore finger drawing" overrides both ways.
            if (e.pointerType === "touch" && gesture !== "stylus" && (styles.Pen.penOnly ?? (pdf ? penSeen() : false))) {
              if (!pan.current) {
                e.currentTarget.setPointerCapture(e.pointerId);
                pan.current = {
                  pointer: e.pointerId,
                  x: e.clientX,
                  y: e.clientY,
                };
              }
              return;
            }
            pan.current = null;
            if (e.pointerType === "touch" && gesture !== "stylus") touchEdit.current = e.pointerId;
            if (tool === "Clip" && e.button !== 5) {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrawing(true);
              setClip(null);
              const origin = pagePoint(e);
              clipping.current = { pointer: e.pointerId, origin };
              setClipBox([origin[0], origin[1], 0, 0]);
              return;
            }
            if (tool === "Lasso" && e.button !== 5) {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrawing(true);
              lasso.begin(e);
              return;
            }
            select([]);
            if (tool === "Eraser" || e.button === 5 || holdErase) return beginErase(e);
            if (!brush) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrawing(true);
            writing.current = {
              origin: pagePoint(e), pressure: 0, samples: 0,
              pointer: e.pointerId,
              stroke: { tool: brush, ...selectedInk(styles[brush]), points: [] },
            };
            move(e);
          }}
          onPointerMove={(e) => {
            navigation.pen(e);
            if (e.pointerType === "pen" && (touchEdit.current !== null || pan.current)) cancelTouch();
            if (navigation.move(e)) return;
            barrelClick(e);
            move(e);
          }}
          onPointerLeave={barrelClick}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
        >
          {(lasso.preview ?? preview ?? lines).map((line, i) => (
            <polyline
              key={i}
              {...paint(line)}
              points={line.points
                .map(([x, y]) => x * 1000 + "," + y * 1000)
                .join(" ")}
            />
          ))}
          {tool === "Lasso" && lasso.overlay}
          {tool === "Clip" && clipBox && (
            <rect data-overlay x={clipBox[0] * 1000} y={clipBox[1] * 1000} width={clipBox[2] * 1000} height={clipBox[3] * 1000}
              stroke="#2384ec" strokeWidth={2} strokeDasharray="6 4" fill="#2384ec" fillOpacity={0.08}
              vectorEffect="non-scaling-stroke" pointerEvents="none" />
          )}
          <polyline
            ref={draft}
            {...paint({
              tool: brush ?? "Pen",
              ...selectedInk(styles[brush ?? "Pen"]),
            })}
          />
        </svg>
        {clips.map((link) => (
          <div key={link.id} className="reader-link" style={{
            left: link.rect[0] * 100 + "%", top: link.rect[1] * 100 + "%",
            width: link.rect[2] * 100 + "%", height: link.rect[3] * 100 + "%",
          }}>
            <button type="button" aria-label={`Open the note linked to this area of page ${page}`}
              title="Open in note" onClick={() => showLinkedNote(link.id)}>
              <Link2 size={14} aria-hidden />
            </button>
          </div>
        ))}
        {placed?.clips.filter((item) => item.page === page).map((item) => (
          <PlacedClip key={item.id} clip={item} movable={tool === "Lasso" || tool === "Scroll"}
            onMove={(rect) => placed.onMove(item.id, page, rect)}
            onRemove={() => placed.onRemove(item.id)}
            onOpenSource={() => placed.onOpenSource(item)} />
        ))}
        {flash && (
          <div key={flash.key} ref={flashRef} className="reader-flash" style={{
            left: flash.rect[0] * 100 + "%", top: flash.rect[1] * 100 + "%",
            width: flash.rect[2] * 100 + "%", height: flash.rect[3] * 100 + "%",
          }} />
        )}
        {tool === "Clip" && clip && (
          <div className="reader-clip" role="button" tabIndex={0}
            aria-label="Drag this clip into the side note"
            style={{
              left: clip.rect[0] * 100 + "%", top: clip.rect[1] * 100 + "%",
              width: clip.rect[2] * 100 + "%", height: clip.rect[3] * 100 + "%",
            }}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && sendClip(clip)) {
                e.preventDefault();
                setClip(null);
                setClipBox(null);
              }
            }}
            onPointerDown={(e) => {
              if (e.button !== 0 || ghost.current) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              const image = document.createElement("img");
              image.src = clip.src;
              image.alt = "";
              image.className = "reader-clip-ghost";
              image.style.width = Math.min(240, e.currentTarget.clientWidth) + "px";
              document.body.append(image);
              ghost.current = { pointer: e.pointerId, image };
              dropClip(e, false);
            }}
            onPointerMove={(e) => dropClip(e, false)}
            onPointerUp={(e) => dropClip(e, true)}
            onPointerCancel={(e) => dropClip(e, true)}>
            <span><GripVertical size={14} aria-hidden /> Drag to note</span>
          </div>
        )}
      </>
    );
  }
  const pageActions: PageAction[] = [];
  if (addPage && !reading)
    pageActions.push({
      label: "Add page", title: "Add a page at the end", icon: FilePlus2, disabled: drawing || saving,
      run: () => addPage().catch((error) => setMessage(error instanceof Error ? error.message : "Could not add a page.")),
    });
  if (pdf && !pane)
    pageActions.push({
      label: "Download with annotations", title: "Download this PDF with your annotations", icon: Download,
      disabled: dirty || drawing || saving || downloading,
      run: () => {
        setDownloading(true);
        setMessage("Preparing download…");
        annotatedPdf({ id, owner, pages, title })
          .then(() => setMessage("Downloaded"))
          .catch((error) => setMessage(error instanceof Error ? error.message : "Could not prepare the download."))
          .finally(() => setDownloading(false));
      },
    });
  return (
    <section data-reader-mode={fullHeight ? reading ? "read" : "markup" : undefined} data-ink-busy={dirty || drawing} className={fullHeight ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0"}>
      <div className={fullHeight ? "note-tools" : "surface sticky top-0 z-20 shrink-0 flex flex-wrap items-center gap-1 !p-2 backdrop-blur-xl [&>button[aria-label]]:!px-0 [&>button[aria-label]]:size-11 [&>select]:!px-2"}>
        {fullHeight && (
          <button className="tool folio-reader-mode" type="button"
            aria-label={reading ? "Show markup tools" : "Enter reading mode"}
            title={reading ? "Show markup tools" : "Enter reading mode"}
            disabled={drawing || dirty || Boolean(conflict)}
            onClick={() => setReading(!reading)}>
            {reading ? <Pencil size={17} /> : <BookOpen size={17} />}
            <span>{reading ? "Markup" : "Read"}</span>
          </button>
        )}
        <button
          hidden={fullHeight && pages === 1}
          aria-label="Previous"
          title="Previous page"
          className="tool"
          disabled={page === 1 || dirty || drawing}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          hidden={fullHeight && pages === 1}
          aria-label="Page"
          title={`Page ${page} of ${pages}`}
          disabled={dirty || drawing}
          value={page}
          onChange={(e) => jumpTo(Number(e.target.value))}
        >
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1} / {pages}
            </option>
          ))}
        </select>
        <button
          hidden={fullHeight && pages === 1}
          aria-label="Next"
          title="Next page"
          className="tool"
          disabled={page === pages || dirty || drawing}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
        {ready && (
          <PageMarks
            {...{ owner, id, pages, page }}
            setPage={jumpTo}
            locked={dirty || drawing}
            trackNote={Boolean(fullHeight)}
          />
        )}
        {returnPage !== undefined && returnPage !== page && (
          <button type="button" className="tool folio-reader-origin"
            disabled={dirty || drawing} onClick={returnToOrigin}
            aria-label={`Return to page ${returnPage}`} title={`Return to page ${returnPage}`}>
            <BackToOrigin size={16} aria-hidden />
            <span>{returnPage}</span>
          </button>
        )}
        <select
          hidden={reading}
          aria-label="Zoom"
          title="Zoom level"
          disabled={drawing}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
        >
          {[...new Set([100, 125, 150, 200,zoom])].sort((a,b) => a-b).map((z) => (
            <option key={z} value={z}>
              {z}%
            </option>
          ))}
        </select>
        {!fullHeight && !pane && (
          <ViewMenu {...{ layout, setLayout, screen }} disabled={drawing} />
        )}
        {fullHeight && !pane && (
          <>
            <ViewMenu {...{ layout, setLayout, focus, setFocus }} actions={pdf ? pageActions : undefined} disabled={drawing} />
            {pdf && <button type="button" className="tool folio-reader-toggle" aria-pressed={noteOpen} aria-label="Note"
              title={noteOpen ? "Hide side note" : "Open a side note"} onClick={toggleNote}>
              <NotebookPen size={17} aria-hidden />
            </button>}
          </>
        )}
        {/* In Notes a PDF's toolbar is full, so these sit in View options instead. */}
        {!(fullHeight && pdf) && pageActions.map(({ label, title: hint, icon: Icon, run, disabled }) => (
          <button key={label} type="button" className="tool" aria-label={label} title={hint} disabled={disabled} onClick={run}>
            <Icon size={17} aria-hidden />
          </button>
        ))}
        {!pdf && !reading && (
          <select aria-label="Page background" value={initialBackground} disabled={backgroundBusy || backgroundRefreshing || drawing}
            onChange={(event) => void changeBackground(event.target.value as NoteBackground)}>
            {noteBackgrounds.map((option) => (
              <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>
            ))}
          </select>
        )}
        {backgroundError && <small role="alert">{backgroundError}</small>}
        <small
          role="status"
          data-saved={!conflict && message === "Saved"}
          className="ml-auto min-w-[4.6em] text-right max-sm:!text-[11px]"
        >
          {conflict
            ? "Another device edited this page. Your edits are shown."
            : message}
        </small>
        {!reading && !pane && <InkBar
          cyclePen={ready && !conflict ? cyclePen : undefined}
          shape={shape} setShape={setShape}
          selectionControls={lasso.controls}
          setTool={next => { select([]); setClip(null); setClipBox(null); setShape("Freehand"); setTool(next); }}
          clipControls={!fullHeight ? undefined : clip ? (
            <div className="flex items-center" role="group" aria-label="Clip">
              <small className="px-2">Drag the box into the note</small>
              <button type="button" className="tool" onClick={() => {
                if (sendClip(clip)) { setClip(null); setClipBox(null); }
              }}>Add to note</button>
              <button type="button" className="tool" onClick={() => { setClip(null); setClipBox(null); }}>Clear</button>
            </div>
          ) : (
            <small className="grid h-11 place-items-center">Drag a rectangle around a diagram</small>
          )}
          {...{ tool, styles, setStyles, drawing, eraserMode, setEraserMode }}
          undo={
            (!lines.length && !hasPast) || saving || conflict || drawing
              ? undefined
              : () => restore(false)
          }
          redo={
            !canRedo || saving || conflict || drawing
              ? undefined
              : () => restore(true)
          }
        />}
        {!backedUp && (
          <small role="alert">
            Device backup unavailable. Keep this page open until saved.
          </small>
        )}
        {conflict && (
          <>
            <button className="tool" onClick={() => resolveConflict(conflict)}>
              {combineInk({ base: conflictBase, value: lines }, conflict)
                ? "Combine edits"
                : "Use my copy"}
            </button>
            <button
              className="tool"
              onClick={() => {
                if (
                  window.confirm(
                    "Discard local edits and load the other device’s copy?",
                  )
                ) {
                  history.current = { past: [], future: [] };
                  setCanRedo(false);
                  setHasPast(false);
                  select([]);
                  accept(conflict);
                }
              }}
            >
              Use other copy
            </button>
          </>
        )}
        {failed && backedUp && (
          <button
            className="tool"
            onClick={() => {
              if (
                window.confirm(
                  "Keep this draft on this device and leave? Reopen this PDF here to finish syncing.",
                )
              ) {
                router.push(
                  location.pathname.startsWith("/study/notes/")
                    ? "/study/notes"
                    : "/study/files",
                );
              }
            }}
          >
            Leave with local draft
          </button>
        )}
        {failed && (
          <button className="tool" onClick={() => setFailed(false)}>
            Retry
          </button>
        )}
      </div>
      <div
        ref={viewportRef}
        onScroll={trackScroll}
        data-flow={continuous ? flow.scroll : undefined}
        className={`reader-viewport overflow-auto rounded-xl bg-slate-500/15 ${fullHeight ? "note-desk min-h-0 flex-1" : "mt-3 max-h-[75dvh]"}`}
      >
        {layout === "page" ? (
          <div className="relative mx-auto" data-note-page={pane ? page : undefined} style={{ width: fullHeight ? `min(${zoom}%, ${zoom * (reading ? 7.4 : 9)}px)` : zoom + "%" }}>
            {surface(false)}
          </div>
        ) : (
          <div className="reader-flow" data-flow={flow.scroll} data-spread={flow.spread || undefined}
            style={flow.scroll === "horizontal"
              ? { height: `calc(${zoom / 100} * (100cqh - 56px))` }
              : { width: `min(${zoom}%, ${zoom * (flow.spread ? 2 : 1) * (reading ? 7.4 : 9)}px)` }}>
            {(continuous ? groupsFor(pages, flow.spread) : [groupOf(page, pages, flow.spread)]).map((group) => (
              <div key={group[0]} className="reader-spread">
                {group.map((n) => n === page ? (
                  <div key={n} className="reader-slot" data-page={n} data-note-page={pane ? n : undefined} data-active-page style={{ aspectRatio: pdf ? aspect(n) : 1 / 1.414 }}>
                    {surface(true)}
                  </div>
                ) : (
                  <PagePreview key={n} pdf={sheetOf(n)} {...{ owner, id, n }} aspect={pdf ? aspect(n) : 1 / 1.414}
                    background={initialBackground} root={viewportRef} onActivate={activate} noteTarget={Boolean(pane)}>
                    {placed?.clips.filter((item) => item.page === n).map((item) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={item.id} src={item.src} alt="" className="placed-clip-preview" style={{
                        left: item.rect[0] * 100 + "%", top: item.rect[1] * 100 + "%",
                        width: item.rect[2] * 100 + "%", height: item.rect[3] * 100 + "%",
                      }} />
                    ))}
                  </PagePreview>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {!fullHeight && <p className="subtle mt-2">
        Tap a selected colour or width to edit it. Bookmarks stay on this device.
      </p>}
    </section>
  );
}
