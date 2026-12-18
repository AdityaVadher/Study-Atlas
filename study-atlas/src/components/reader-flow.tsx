"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { NoteBackground, Stroke } from "@/lib/reader-types";
import { paint } from "@/lib/ink-tools";
import { Check, Focus, LayoutTemplate, Maximize, Minimize } from "lucide-react";
import { requestReader } from "./reader-controls";

export const readerLayouts = {
  page: "One page",
  spread: "Two pages",
  vertical: "Vertical scroll",
  "vertical-spread": "Vertical, two pages",
  horizontal: "Horizontal scroll",
  "horizontal-spread": "Horizontal, two pages",
} as const;
export type ReaderLayout = keyof typeof readerLayouts;
export type Flow = "page" | "vertical" | "horizontal";
export type Rect = [number, number, number, number];

export function isLayout(value: unknown): value is ReaderLayout {
  return typeof value === "string" && value in readerLayouts;
}
export function flowOf(layout: ReaderLayout): { scroll: Flow; spread: boolean } {
  const scroll = layout.startsWith("vertical") ? "vertical" : layout.startsWith("horizontal") ? "horizontal" : "page";
  return { scroll, spread: layout.endsWith("spread") };
}
/** Pages 1–2, 3–4… share a spread, matching a printed book opened flat. */
export function groupOf(page: number, pages: number, spread: boolean) {
  if (!spread) return [page];
  const first = page % 2 ? page : page - 1;
  return first + 1 <= pages ? [first, first + 1] : [first];
}
export function groupsFor(pages: number, spread: boolean) {
  const groups: number[][] = [];
  for (let n = 1; n <= pages; n += spread ? 2 : 1) groups.push(groupOf(n, pages, spread));
  return groups;
}

/* Recently rendered pages, so a page switch in a scrolling layout never flashes blank. */
const bitmaps = new Map<string, HTMLCanvasElement>();
export function rememberBitmap(key: string, canvas: HTMLCanvasElement) {
  const held = bitmaps.get(key);
  if (held && held.width > canvas.width) return;
  bitmaps.delete(key);
  bitmaps.set(key, canvas);
  while (bitmaps.size > 6) bitmaps.delete(bitmaps.keys().next().value!);
}
export function cachedBitmap(key: string) {
  const canvas = bitmaps.get(key);
  if (canvas) {
    bitmaps.delete(key);
    bitmaps.set(key, canvas);
  }
  return canvas;
}
const inkCache = new Map<string, Stroke[]>();
export function rememberInk(key: string, lines: Stroke[]) {
  inkCache.set(key, lines);
}

export function Ink({ lines }: { lines: Stroke[] }) {
  return lines.map((line, i) => (
    <polyline key={i} {...paint(line)} points={line.points.map(([x, y]) => x * 1000 + "," + y * 1000).join(" ")} />
  ));
}

/** A read-only page in a scrolling layout. Pen or mouse makes it the editable page. */
export function PagePreview({ pdf, owner, id, n, aspect, background, root, onActivate, noteTarget, children }: {
  pdf?: PDFDocumentProxy;
  owner: string;
  id: string;
  n: number;
  aspect: number;
  background: NoteBackground;
  root: RefObject<HTMLDivElement | null>;
  onActivate: (n: number) => void;
  /** Marks a page of the module's note as a drop target for clips. */
  noteTarget?: boolean;
  children?: React.ReactNode;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [lines, setLines] = useState<Stroke[]>([]);
  useEffect(() => {
    const element = slot.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: root.current,
      rootMargin: "700px",
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [root]);
  useEffect(() => {
    if (!near) return;
    let stopped = false;
    const key = id + ":" + n;
    async function loadInk(): Promise<Stroke[]> {
      const cached = inkCache.get(key);
      if (cached) return cached;
      try {
        const saved = localStorage.getItem("study-atlas:ink:" + owner + ":" + id + ":" + n);
        if (saved) return JSON.parse(saved).value;
      } catch { /* Server copy below. */ }
      const data: { value: Stroke[] } = await requestReader({ action: "load", id, page: n }, owner);
      inkCache.set(key, data.value);
      return data.value;
    }
    loadInk()
      .then((value) => { if (!stopped) setLines(value); })
      .catch(() => { /* The page stays readable without ink. */ });
    const output = canvas.current;
    async function draw() {
      if (!pdf || !output) return;
      const held = cachedBitmap(key);
      if (held) {
        output.width = held.width;
        output.height = held.height;
        output.getContext("2d")!.drawImage(held, 0, 0);
        return;
      }
      const sheet = await pdf.getPage(n);
      const base = sheet.getViewport({ scale: 1 });
      const width = Math.min(1500, (slot.current?.clientWidth || 700) * Math.min(2, window.devicePixelRatio || 1));
      const viewport = sheet.getViewport({ scale: width / base.width });
      const buffer = document.createElement("canvas");
      buffer.width = viewport.width;
      buffer.height = viewport.height;
      await sheet.render({ canvas: buffer, viewport }).promise;
      if (stopped) return;
      output.width = buffer.width;
      output.height = buffer.height;
      output.getContext("2d")!.drawImage(buffer, 0, 0);
      rememberBitmap(key, buffer);
    }
    draw().catch(() => { /* A blank sheet keeps the layout stable. */ });
    return () => {
      stopped = true;
      // Far-away pages give their pixels back; iPad Safari caps canvas memory.
      if (output) output.width = output.height = 0;
    };
  }, [near, pdf, id, n, owner]);
  return (
    <div ref={slot} className="reader-slot" data-page={n} data-note-page={noteTarget ? n : undefined} style={{ aspectRatio: aspect }}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch" && e.button === 0) onActivate(n);
      }}>
      {pdf
        ? <canvas ref={canvas} className="absolute inset-0 size-full" aria-label={`Page ${n}`} />
        : <div className="note-paper absolute inset-0" data-background={background} />}
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full"
        fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Ink lines={lines} />
      </svg>
      {children}
    </div>
  );
}

/** Crops page pixels plus ink for the side note, capped so notes stay small. */
export async function cropClip(page: HTMLCanvasElement | null, ink: SVGSVGElement, rect: Rect) {
  const box = ink.getBoundingClientRect();
  const width = page?.width || 1600;
  const height = page?.height || Math.round((width * box.height) / Math.max(1, box.width));
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  const context = sheet.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  if (page?.width) context.drawImage(page, 0, 0);
  const copy = ink.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("[data-overlay]").forEach((node) => node.remove());
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.removeAttribute("class");
  copy.removeAttribute("style");
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    context.drawImage(image, 0, 0, width, height);
  } catch {
    /* The clip keeps the page without ink. */
  } finally {
    URL.revokeObjectURL(url);
  }
  const [x, y, w, h] = rect;
  const sx = x * width, sy = y * height, sw = Math.max(1, w * width), sh = Math.max(1, h * height);
  const scale = Math.min(1, 1200 / sw);
  const out = document.createElement("canvas");
  out.width = Math.round(sw * scale);
  out.height = Math.round(sh * scale);
  out.getContext("2d")!.drawImage(sheet, sx, sy, sw, sh, 0, 0, out.width, out.height);
  let src = out.toDataURL("image/webp", 0.9);
  if (!src.startsWith("data:image/webp")) src = out.toDataURL("image/png");
  return { src, width: out.width, height: out.height };
}

/** Page layout choices and focus mode, folded into one toolbar button. */
/** A page command shown in the toolbar, or in View options where the toolbar is full. */
export type PageAction = {
  label: string; title: string; icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  run: () => void; disabled: boolean;
};
export function ViewMenu({ layout, setLayout, focus, setFocus, screen, actions, disabled }: {
  layout: ReaderLayout;
  setLayout: (layout: ReaderLayout) => void;
  focus?: boolean;
  setFocus?: (focus: boolean) => void;
  /** Full screen, offered where focus mode is not. */
  screen?: { on: boolean; toggle: () => void };
  actions?: PageAction[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  return (
    <span ref={root} className="reader-view">
      <button type="button" className="tool" aria-label="View options" title={screen ? "Page layout and full screen" : "Page layout and focus mode"}
        aria-expanded={open} aria-pressed={Boolean(focus || screen?.on) || layout !== "page"} disabled={disabled}
        onClick={() => setOpen(!open)}>
        <LayoutTemplate size={17} aria-hidden />
      </button>
      {open && (
        <span role="group" aria-label="View options" className="reader-view-panel">
          <small>Pages</small>
          {(Object.entries(readerLayouts) as [ReaderLayout, string][]).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={layout === value}
              onClick={() => { setLayout(value); setOpen(false); }}>
              {label}{layout === value && <Check size={15} aria-hidden />}
            </button>
          ))}
          {setFocus && <>
            <hr />
            <button type="button" aria-pressed={Boolean(focus)} onClick={() => { setFocus(!focus); setOpen(false); }}>
              <Focus size={15} aria-hidden /> Focus mode <kbd>Esc</kbd>
            </button>
          </>}
          {actions?.length ? <>
            <hr />
            {actions.map(({ label, title, icon: Icon, run, disabled: off }) => (
              <button key={label} type="button" title={title} disabled={off} onClick={() => { run(); setOpen(false); }}>
                <Icon size={15} aria-hidden /> {label}
              </button>
            ))}
          </> : null}
          {screen && <>
            <hr />
            <button type="button" aria-pressed={screen.on} onClick={() => { screen.toggle(); setOpen(false); }}>
              {screen.on ? <Minimize size={15} aria-hidden /> : <Maximize size={15} aria-hidden />}
              {screen.on ? "Exit full screen" : "Full screen"} <kbd>Esc</kbd>
            </button>
          </>}
        </span>
      )}
    </span>
  );
}
