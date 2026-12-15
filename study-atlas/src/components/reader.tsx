"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { InkBar, type Tool } from "./ink-bar";
import { PageMarks, readingKey } from "./reading-position";
import {
  defaults,
  loadTools,
  selectedInk,
  type Toolbox,
  paint,
  hitStroke,
} from "@/lib/ink-tools";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Stroke } from "@/lib/reader-types";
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
};
export function Reader({ owner, id, pages, start, question, top }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(start);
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
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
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
      updateStyles(loadTools(prefs));
      setPdf(document);
    }
    open().catch(() =>
      setError("Could not open this PDF. Reload to try again."),
    );
    return () => {
      stopped = true;
      void document?.destroy();
    };
  }, [id, owner, pages, question, prefs]);
  if (!pdf) return <p role="status">{error || "Opening PDF…"}</p>;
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
        tool,
        setTool,
        styles,
        setStyles,
        zoom,
        setZoom,
      }}
      question={page === start ? question : undefined}
      top={top}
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
  tool,
  setTool,
  styles,
  setStyles,
  zoom,
  setZoom,
  question,
  top,
}: {
  pdf: PDFDocumentProxy;
  owner: string;
  id: string;
  page: number;
  pages: number;
  setPage: (n: number) => void;
  tool: Tool;
  styles: Toolbox;
  setStyles: (next: Toolbox) => void;
  setTool: (t: Tool) => void;
  zoom: number;
  setZoom: (n: number) => void;
  question?: string;
  top?: number;
}) {
  const pan = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const history = useRef<{ past: Stroke[][]; future: Stroke[][] }>({
    past: [],
    future: [],
  });
  const brush = tool === "Pen" || tool === "Highlight" ? tool : null;
  const canvas = useRef<HTMLCanvasElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const draft = useRef<SVGPolylineElement>(null);
  const writing = useRef<{ pointer: number; stroke: Stroke } | null>(null);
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
    [storageKey],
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
    [storageKey],
  );

  useEffect(() => {
    let stopped = false;
    const output = canvas.current!;
    async function load() {
      const [sheet, data] = await Promise.all([
        pdf.getPage(page),
        requestReader({ action: "load", id, page }, owner),
      ]);
      if (stopped) return;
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
      if (
        event.type === "click" &&
        !(event.target instanceof Element && event.target.closest("a[href]"))
      )
        return;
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
  }, [dirty, drawing, failed]);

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
        const snapshot = { revision: saved.revision, value: lines };
        if (latest.current === lines) accept(snapshot);
        else {
          baseInk.current = snapshot;
          backUp(latest.current);
        }
      } catch (e) {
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
        setSaving(false);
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
    [backUp],
  );

  const [hasPast, setHasPast] = useState(false);
  const record = useCallback(
    (next: Stroke[]) => {
      history.current.past.push(latest.current);
      if (history.current.past.length > 100) history.current.past.shift();
      history.current.future = [];
      setHasPast(true);
      edit(next);
    },
    [edit],
  );
  const [canRedo, setCanRedo] = useState(false);
  const restore = useCallback(
    (redo: boolean) => {
      const { past, future } = history.current;
      const current = latest.current;
      const next = redo
        ? future.pop()
        : (past.pop() ?? (current.length ? current.slice(0, -1) : undefined));
      if (!next) return;
      (redo ? past : future).push(current);
      setHasPast(past.length > 0);
      setCanRedo(future.length > 0);
      edit(next);
    },
    [edit],
  );
  function resolveConflict(cloud: InkSnapshot) {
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
        writing.current ||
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
        if ((key === "z" || key === "y") && !saving) {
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
    zoom,
    page,
    pages,
    setPage,
    conflict,
    restore,
  ]);
  function move(e: PointerEvent<SVGSVGElement>) {
    const drag = pan.current;
    if (drag && drag.pointer === e.pointerId && viewportRef.current) {
      const container = viewportRef.current;
      const before = container.scrollTop;
      container.scrollBy(drag.x - e.clientX, drag.y - e.clientY);
      const remaining = drag.y - e.clientY - (container.scrollTop - before);
      if (Math.abs(remaining) > 1) window.scrollBy(0, remaining);
      drag.x = e.clientX;
      drag.y = e.clientY;
      return;
    }
    const active = writing.current;
    if (!active || e.pointerId !== active.pointer) return;
    const r = e.currentTarget.getBoundingClientRect();
    const unit = (v: number) => Math.max(0, Math.min(1, v));
    const x = unit((e.clientX - r.left) / r.width),
      y = unit((e.clientY - r.top) / r.height);
    const last = active.stroke.points.at(-1);
    if (last && last[0] === x && last[1] === y) return;
    active.stroke.points.push([x, y]);
    const point = e.currentTarget.createSVGPoint();
    point.x = x * 1000;
    point.y = y * 1000;
    draft.current!.points.appendItem(point);
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (pan.current?.pointer === e.pointerId) pan.current = null;
    const active = writing.current;
    if (!active || active.pointer !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    if (active.stroke.points.length === 1)
      active.stroke.points.push(active.stroke.points[0]);
    writing.current = null;
    setDrawing(false);
    draft.current!.points.clear();
    setCanRedo(false);
    record([...latest.current, active.stroke]);
  }
  return (
    <section data-ink-busy={dirty || drawing} className="min-w-0">
      <div className="surface sticky top-0 z-20 flex flex-wrap items-center gap-1 !p-2 backdrop-blur-xl [&>button[aria-label]]:!px-0 [&>button[aria-label]]:size-11 [&>select]:!px-2">
        <button
          aria-label="Previous"
          title="Previous"
          className="tool"
          disabled={page === 1 || dirty || drawing}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          aria-label="Page"
          disabled={dirty || drawing}
          value={page}
          onChange={(e) => setPage(Number(e.target.value))}
        >
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1} / {pages}
            </option>
          ))}
        </select>
        <button
          aria-label="Next"
          title="Next"
          className="tool"
          disabled={page === pages || dirty || drawing}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
        {ready && (
          <PageMarks
            {...{ owner, id, pages, page, setPage }}
            locked={dirty || drawing}
          />
        )}
        <select
          aria-label="Zoom"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
        >
          {[100, 125, 150, 200].map((z) => (
            <option key={z} value={z}>
              {z}%
            </option>
          ))}
        </select>
        <small
          role="status"
          className="ml-auto min-w-[4.6em] text-right max-sm:!text-[11px]"
        >
          {conflict
            ? "Another device edited this page. Your edits are shown."
            : message}
        </small>
        <InkBar
          {...{ tool, setTool, styles, setStyles, drawing }}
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
        />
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
        className="overflow-auto max-h-[75dvh] mt-3 rounded-xl bg-slate-500/15"
      >
        <div className="relative mx-auto" style={{ width: zoom + "%" }}>
          <canvas ref={canvas} className="block w-full" />
          {question && (
            <div
              ref={marker}
              className="pointer-events-none absolute w-full border-t-2 border-sky-500"
              style={{ top: top + "%" }}
            >
              <span className="bg-sky-700 text-white px-2 rounded-b">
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
            onPointerDown={(e) => {
              if (!ready || conflict || writing.current || tool === "Scroll")
                return;
              if (e.pointerType === "touch") {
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
              if (tool === "Eraser" || e.button === 5) {
                const rect = e.currentTarget.getBoundingClientRect();
                const index = hitStroke(
                  latest.current,
                  e.clientX - rect.left,
                  e.clientY - rect.top,
                  rect.width,
                  rect.height,
                );
                if (index !== -1) {
                  setCanRedo(false);
                  record(latest.current.filter((_, i) => i !== index));
                }
                return;
              }
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrawing(true);
              writing.current = {
                pointer: e.pointerId,
                stroke: { tool, ...selectedInk(styles[tool]), points: [] },
              };
              move(e);
            }}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={finish}
            onLostPointerCapture={finish}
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
      <p className="subtle mt-2">
        Tap the selected colour or stroke again to customise it. Write with a
        stylus or mouse and scroll with a finger. Tap a stroke with the eraser
        to remove it. Bookmarks stay on this device. Wait for Saved before
        leaving.
      </p>
    </section>
  );
}
