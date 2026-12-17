"use client";
import "./reader-folio.css";
import { CornerUpLeft as BackToOrigin, BookOpen, Pencil, ChevronLeft, ChevronRight } from "lucide-react";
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
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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
};
export function Reader({ owner, id, pages, start, question, top, fullHeight, handwritten, initialBackground }: Props) {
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
  const [eraserMode, setEraserMode] = useState<EraserMode>("Stroke");
  const [tool, setTool] = useState<Tool>("Pen");
  const [styles, updateStyles] = useState<Toolbox>(defaults);
  const prefs = "study-atlas:brushes:" + owner;
  function setStyles(next: Toolbox) {
    updateStyles(next);
    try {
      localStorage.setItem(prefs, JSON.stringify(next));
    } catch {
      /* In-memory presets remain usable. */
    }
  }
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
  useEffect(() => {
    if (handwritten) return;
    let stopped = false,
      document: PDFDocumentProxy | undefined;
    async function open() {
      const modulePath = "/pdf.min.mjs";
      const [api, { url }] = await Promise.all([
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
            pendingPage <= pages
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
  }, [id, owner, pages, question, prefs, handwritten]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => updateStyles(loadTools(prefs)));
    return () => cancelAnimationFrame(frame);
  }, [prefs]);
  if (!pdf && !handwritten) return <p role="status">{error || "Opening PDF…"}</p>;
  return (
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
        setTool,
        eraserMode,
        setEraserMode,
        styles,
        setStyles,
        zoom,
        setZoom,
      }}
      question={page === start ? question : undefined}
      top={top}
      fullHeight={fullHeight}
      initialBackground={initialBackground ?? "blank"}
    />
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
  question?: string;
  top?: number;
  fullHeight?: boolean;
  initialBackground: NoteBackground;
}) {
  const [backgroundRefreshing, refreshBackground] = useTransition();
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [backgroundError, setBackgroundError] = useState("");
  async function changeBackground(next: NoteBackground) {
    setBackgroundBusy(true);
    setBackgroundError("");
    try {
      await requestReader({ action: "background", id, background: next }, owner);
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
      const [sheet, data] = await Promise.all([
        pdf?.getPage(page),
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
  }, [pdf, id, page, owner, storageKey, accept]);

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
  function cyclePen() {
    if (reading || !ready || conflict || drawing || writing.current || erasing.current || pan.current) return;
    select([]);
    setShape("Freehand");
    const colour = tool === "Pen" ? styles.Pen.colour + 1 : 0;
    if (colour === styles.Pen.colours.length) {
      setTool("Eraser");
    } else {
      setStyles({ ...styles, Pen: { ...styles.Pen, colour } });
      setTool("Pen");
    }
  }
  function barrelClick(e: PointerEvent<SVGSVGElement>) {
    if (reading) return false;
    const pressed = penButton(e, hoverPointer);
    const held = barrelPointer.current === e.pointerId;
    if (pressed && !held) cyclePen();
    if (pressed && e.type !== "pointerup") barrelPointer.current = e.pointerId;
    else if (held) barrelPointer.current = null;
    if (pressed) e.preventDefault();
    return pressed;
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (lasso.update(e)) return;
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
    setDrawing(false);
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    navigation.end(e);
    if (touchEdit.current === e.pointerId) touchEdit.current = null;
    barrelClick(e);
    if (lasso.update(e, true)) { setDrawing(false); return; }
    if (pan.current?.pointer === e.pointerId) pan.current = null;
    const erase = erasing.current;
    if (erase && erase.pointer === e.pointerId) {
      if (e.type === "pointerup") move(e);
      erasing.current = null;
      setDrawing(false);
      setPreview(null);
      if (e.type === "pointerup" && erase.value !== latest.current) {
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
        {!reading && <InkBar
          cyclePen={ready && !conflict ? cyclePen : undefined}
          shape={shape} setShape={setShape}
          selectionControls={lasso.controls}
          setTool={next => { select([]); setShape("Freehand"); setTool(next); }}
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
        className={`overflow-auto rounded-xl bg-slate-500/15 ${fullHeight ? "note-desk min-h-0 flex-1" : "mt-3 max-h-[75dvh]"}`}
      >
        <div className="relative mx-auto" style={{ width: fullHeight ? `min(${zoom}%, ${zoom * (reading ? 7.4 : 9)}px)` : zoom + "%" }}>
          {pdf
            ? <canvas ref={canvas} className="block w-full" />
            : <div className="note-paper aspect-[1/1.414] w-full" data-background={initialBackground} />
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
              navigation.pen(e);
              if (e.pointerType === "pen") cancelTouch();
              if (barrelClick(e)) return;
              if (e.button !== 0 && e.button !== 5) return;
              if (!ready || conflict || tool === "Scroll") return;
              if (drawing && touchEdit.current === null && !replacingTouch) return;
              const gesture = navigation.start(e);
              if (gesture === "ignore") return;
              if (gesture === "pinch") { cancelTouch(); return; }
              if (writing.current || erasing.current || (drawing && !replacingTouch)) return;
              if (e.pointerType === "touch" && (pdf || styles.Pen.penOnly)) {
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
              if (e.pointerType === "touch") touchEdit.current = e.pointerId;
              if (tool === "Lasso" && e.button !== 5) {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrawing(true);
                lasso.begin(e);
                return;
              }
              select([]);
              if (tool === "Eraser" || e.button === 5) {
                const rect = e.currentTarget.getBoundingClientRect();
                const point: [number, number] = [e.clientX - rect.left, e.clientY - rect.top];
                let value = latest.current;
                if (eraserMode === "Stroke") {
                  const index = hitStroke(value, ...point, rect.width, rect.height);
                  if (index >= 0) value = value.filter((_, i) => i !== index);
                } else {
                  value = eraseSweep(value, point, point, rect.width, rect.height, eraserMode);
                }
                e.currentTarget.setPointerCapture(e.pointerId);
                erasing.current = { pointer: e.pointerId, last: point, value };
                setDrawing(true);
                setPreview(value);
                return;
              }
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
            <polyline
              ref={draft}
              {...paint({
                tool: brush ?? "Pen",
                ...selectedInk(styles[brush ?? "Pen"]),
              })}
            />
          </svg>
        </div>
      </div>
      {!fullHeight && <p className="subtle mt-2">
        Tap a selected colour or width to edit it. Bookmarks stay on this device.
      </p>}
    </section>
  );
}
