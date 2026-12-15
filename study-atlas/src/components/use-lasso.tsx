import { useRef, useState, type PointerEvent } from "react";
import { Copy, Minus, Plus, Trash2, X } from "lucide-react";
import { bounds, enclosed, transform, type Point } from "@/lib/ink-selection";
import { hitStroke } from "@/lib/ink-tools";
import type { Stroke } from "@/lib/reader-types";

type Input = PointerEvent<SVGSVGElement>;
export function pagePoint(e: Input): Point {
  const r = e.currentTarget.getBoundingClientRect();
  const unit = (v: number) => Math.max(0, Math.min(1, v));
  return [unit((e.clientX - r.left) / r.width), unit((e.clientY - r.top) / r.height)];
}

export function useLasso(lines: Stroke[], record: (next: Stroke[]) => void, locked: boolean) {
  const [selection, select] = useState<number[]>([]);
  const [path, setPath] = useState<Point[]>([]);
  const [preview, show] = useState<Stroke[] | null>(null);
  const gesture = useRef<{ pointer: number; moving: boolean; points: Point[] } | null>(null);
  const box = selection.length ? bounds(preview ?? lines, selection) : null;
  function clear() {
    select([]);
  }
  function cancel() {
    gesture.current = null;
    setPath([]);
    show(null);
  }
  function begin(e: Input) {
    const [x, y] = pagePoint(e);
    const r = e.currentTarget.getBoundingClientRect();
    const moving =
      !!box &&
      x >= box.left - 12 / r.width &&
      x <= box.right + 12 / r.width &&
      y >= box.top - 12 / r.height &&
      y <= box.bottom + 12 / r.height;
    if (!moving) clear();
    gesture.current = { pointer: e.pointerId, moving, points: [[x, y]] };
  }
  function update(e: Input, end = false) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return false;
    const [x, y] = pagePoint(e);
    const [u, v] = g.points[0];
    if (end) {
      gesture.current = null;
      setPath([]);
      show(null);
      if (e.type !== "pointerup") return true;
    }
    if (g.moving) {
      if (x !== u || y !== v) {
        const next = transform(lines, selection, x - u, y - v);
        if (end) record(next);
        else show(next);
      } else show(null);
    } else {
      g.points.push([x, y]);
      if (!end) setPath(g.points.slice());
      else {
        const { width, height } = e.currentTarget.getBoundingClientRect();
        if (g.points.every(([a, b]) => Math.hypot((a - u) * width, (b - v) * height) < 6)) {
          const i = hitStroke(lines, u * width, v * height, width, height);
          select(i < 0 ? [] : [i]);
        } else select(enclosed(lines, g.points));
      }
    }
    return true;
  }

  function copy() {
    if (!box) return;
    const next = transform(
      lines,
      selection,
      box.right > 0.96 ? -0.035 : 0.035,
      box.bottom > 0.96 ? -0.035 : 0.035,
    );
    record([...lines, ...selection.map((i) => next[i])]);
    select(selection.map((_, i) => lines.length + i));
  }
  function remove() {
    const ids = new Set(selection);
    clear();
    record(lines.filter((_, i) => !ids.has(i)));
  }
  const actions = [
    ["Shrink selection", Minus, () => record(transform(lines, selection, 0, 0, 0.9))],
    ["Enlarge selection", Plus, () => record(transform(lines, selection, 0, 0, 1.1))],
    ["Copy selection", Copy, copy],
    ["Delete selection", Trash2, remove],
    ["Clear selection", X, clear],
  ] as const;
  const controls = box ? (
    <div className="flex items-center" role="group" aria-label="Selection">
      <small className="px-2">{selection.length} selected</small>
      {actions.map(([label, Icon, action]) => (
        <button
          key={label}
          type="button"
          className="grid size-11 place-items-center rounded-xl hover:bg-current/10 disabled:opacity-40"
          disabled={locked || (label === "Copy selection" && lines.length + selection.length > 5000)}
          aria-label={label}
          title={label}
          onClick={action}
        >
          <Icon size={19} />
        </button>
      ))}
    </div>
  ) : (
    <small className="grid h-11 place-items-center">Circle strokes or tap one to select</small>
  );
  const overlay = (
    <g
      stroke="#2384ec"
      strokeWidth={2}
      strokeDasharray="5 4"
      fill="#2384ec"
      fillOpacity={0.09}
      pointerEvents="none"
    >
      {path.length > 0 && (
        <polygon
          vectorEffect="non-scaling-stroke"
          points={path.map(([x, y]) => x * 1000 + "," + y * 1000).join(" ")}
        />
      )}
      {box && (
        <rect
          vectorEffect="non-scaling-stroke"
          x={box.left * 1000 - 8}
          y={box.top * 1000 - 8}
          width={(box.right - box.left) * 1000 + 16}
          height={(box.bottom - box.top) * 1000 + 16}
          rx={6}
        />
      )}
    </g>
  );
  return { cancel, begin, update, controls, overlay, preview, select };
}
