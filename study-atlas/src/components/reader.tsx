"use client";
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
type Tool = Stroke["tool"] | "Scroll";
export function Reader({ owner, id, pages, start, question, top }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(start);
  const [tool, setTool] = useState<Tool>("Scroll");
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
          const pendingPage = Number(draftKey?.slice(prefix.length));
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
  }, [id, owner, pages, question]);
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
  setTool: (t: Tool) => void;
  zoom: number;
  setZoom: (n: number) => void;
  question?: string;
  top?: number;
}) {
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
        e.shiftKey ||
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
        if (e.key.toLowerCase() === "z" && !saving && lines.length) {
          e.preventDefault();
          edit(lines.slice(0, -1));
        }
        return;
      }
      if (dirty || zoom > 100) return;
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
    edit,
  ]);
  function move(e: PointerEvent<SVGSVGElement>) {
    const active = writing.current;
    if (!active || e.pointerId !== active.pointer) return;
    const r = e.currentTarget.getBoundingClientRect();
    const unit = (v: number) => Math.max(0, Math.min(1, v));
    const x = unit((e.clientX - r.left) / r.width),
      y = unit((e.clientY - r.top) / r.height);
    active.stroke.points.push([x, y]);
    const point = e.currentTarget.createSVGPoint();
    point.x = x * 1000;
    point.y = y * 1000;
    draft.current!.points.appendItem(point);
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const active = writing.current;
    if (!active || active.pointer !== e.pointerId) return;
    writing.current = null;
    setDrawing(false);
    draft.current!.points.clear();
    edit([...latest.current, active.stroke]);
  }
  const paint = (t: Tool) => ({
    stroke: t === "Pen" ? "#003e91" : "#ffdc00",
    strokeWidth: t === "Pen" ? 2.4 : 20,
    opacity: t === "Pen" ? 1 : 0.38,
  });
  return (
    <section data-ink-busy={dirty || drawing} className="min-w-0">
      <div className="surface sticky top-0 z-10 flex flex-wrap items-center gap-2 !p-3">
        <button
          className="tool"
          disabled={page === 1 || dirty || drawing}
          onClick={() => setPage(page - 1)}
        >
          Previous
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
          className="tool"
          disabled={page === pages || dirty || drawing}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
        {(["Scroll", "Pen", "Highlight"] as const).map((t) => (
          <button
            key={t}
            className="tool"
            aria-pressed={t === tool}
            onClick={() => setTool(t)}
          >
            {t}
          </button>
        ))}
        <button
          className="tool"
          disabled={!lines.length || saving || !!conflict || drawing}
          onClick={() => edit(lines.slice(0, -1))}
        >
          Undo
        </button>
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
        <small role="status">
          {conflict
            ? "Another device edited this page. Your edits are shown."
            : message}
        </small>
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
                )
                  accept(conflict);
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
      <div className="overflow-auto max-h-[75dvh] mt-3 rounded-xl bg-slate-500/15">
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
              if (
                !ready ||
                conflict ||
                writing.current ||
                tool === "Scroll" ||
                e.pointerType === "touch"
              )
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrawing(true);
              writing.current = {
                pointer: e.pointerId,
                stroke: { tool, points: [] },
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
                {...paint(line.tool)}
                points={line.points
                  .map(([x, y]) => x * 1000 + "," + y * 1000)
                  .join(" ")}
              />
            ))}
            <polyline ref={draft} {...paint(tool)} />
          </svg>
        </div>
      </div>
      <p className="subtle mt-2">
        Use a pen or mouse to write. Switch to Scroll to pan with a finger. Wait
        for Saved before leaving.
      </p>
    </section>
  );
}
