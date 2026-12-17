"use client";
import { Link2, X } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import type { Rect } from "./reader-flow";
import type { NoteClip } from "@/lib/note-clips";

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** A clip on a note page: drag to move, drag the corner to resize, link back to its source. */
export function PlacedClip({ clip, movable, onMove, onRemove, onOpenSource }: {
  clip: NoteClip;
  movable: boolean;
  onMove: (rect: Rect) => void;
  onRemove: () => void;
  onOpenSource: () => void;
}) {
  const [live, setLive] = useState<Rect | null>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; start: Rect; box: DOMRect; resize: boolean } | null>(null);
  const rect = live ?? clip.rect;
  function begin(e: PointerEvent<HTMLElement>, resize: boolean) {
    if (!movable || e.button !== 0) return;
    const page = e.currentTarget.closest("[data-note-page]")?.getBoundingClientRect();
    if (!page) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, start: rect, box: page, resize };
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = (e.clientX - d.x) / d.box.width, dy = (e.clientY - d.y) / d.box.height;
    const [x, y, w, h] = d.start;
    if (d.resize) {
      // Corner drags keep the clip's proportions.
      const width = clamp(w + dx, 0.05, 1 - x);
      setLive([x, y, width, Math.min(1 - y, h * (width / w))]);
    } else setLive([clamp(x + dx, 0, 1 - w), clamp(y + dy, 0, 1 - h), w, h]);
  }
  function end(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (live && live.some((n, i) => Math.abs(n - d.start[i]) > 0.001)) onMove(live);
    setLive(null);
  }
  const handlers = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
  return (
    <div className="placed-clip" data-movable={movable || undefined} data-clip-id={clip.id}
      style={{ left: rect[0] * 100 + "%", top: rect[1] * 100 + "%", width: rect[2] * 100 + "%", height: rect[3] * 100 + "%" }}
      onPointerDown={(e) => begin(e, false)} {...handlers}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={clip.src} alt={`Clip from page ${clip.sourcePage ?? ""}`} draggable={false} />
      <div className="placed-clip-actions">
        {clip.sourceId && (
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onOpenSource}
            aria-label={`Open the source, page ${clip.sourcePage}`} title="Open where this was clipped">
            <Link2 size={13} aria-hidden /> p.{clip.sourcePage}
          </button>
        )}
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onRemove}
          aria-label="Remove clip" title="Remove clip">
          <X size={13} aria-hidden />
        </button>
      </div>
      {movable && <span className="placed-clip-resize" aria-hidden onPointerDown={(e) => begin(e, true)} {...handlers} />}
    </div>
  );
}
