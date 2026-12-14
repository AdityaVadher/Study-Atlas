"use client";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Stroke } from "@/lib/reader-types";
import { requestReader } from "./reader-controls";

type Props = {
  id: string;
  pages: number;
  start: number;
  question?: string;
  top?: number;
};
type Tool = Stroke["tool"] | "Scroll";
export function Reader({ id, pages, start, question, top }: Props) {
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
        requestReader({ action: "open", id }),
      ]);
      api.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      document = await api.getDocument({
        url,
        isEvalSupported: false,
        disableRange: true,
        disableStream: true,
      }).promise;
      if (stopped) await document.destroy();
      else setPdf(document);
    }
    open().catch(() =>
      setError("Could not open this PDF. Reload to try again."),
    );
    return () => {
      stopped = true;
      void document?.destroy();
    };
  }, [id]);
  if (!pdf) return <p role="status">{error || "Opening PDF…"}</p>;
  return (
    <Page
      key={page}
      {...{ pdf, id, page, pages, setPage, tool, setTool, zoom, setZoom }}
      question={page === start ? question : undefined}
      top={top}
    />
  );
}

function Page({
  pdf,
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
  const revision = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    const output = canvas.current!;
    async function load() {
      const [sheet, data] = await Promise.all([
        pdf.getPage(page),
        requestReader({ action: "load", id, page }),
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
      revision.current = data.revision;
      setLines(data.value);
      setReady(true);
      setMessage("Saved");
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
  }, [pdf, id, page]);
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!dirty || saving || failed) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      setMessage("Saving…");
      try {
        const saved = await requestReader({
          action: "save",
          id,
          page,
          revision: revision.current,
          value: lines,
        });
        revision.current = saved.revision;
        if (latest.current === lines) {
          setDirty(false);
          setMessage("Saved");
        }
      } catch (e) {
        setFailed(true);
        setMessage(e instanceof Error ? e.message : "Not saved.");
      } finally {
        setSaving(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [dirty, lines, id, page, saving, failed]);
  function edit(next: Stroke[]) {
    latest.current = next;
    setDirty(true);
    setMessage("Unsaved");
    setLines(next);
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        !ready ||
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
        if (e.key.toLowerCase() === "z" && !saving && !failed && lines.length) {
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
  }, [ready, saving, failed, lines, dirty, zoom, page, pages, setPage]);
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
    edit([...lines, active.stroke]);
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
          disabled={page === 1 || dirty}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <select
          aria-label="Page"
          disabled={dirty}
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
          disabled={page === pages || dirty}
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
          disabled={!lines.length || saving || failed}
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
        <small role="status">{message}</small>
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
                failed ||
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
