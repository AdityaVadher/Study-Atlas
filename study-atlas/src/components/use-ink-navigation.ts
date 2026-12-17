import { useRef, type PointerEvent, type RefObject } from "react";
import type { Point } from "@/lib/ink-selection";

type Input = PointerEvent<SVGSVGElement>;

function describe(a: Point, b: Point) {
  return {
    x: (a[0] + b[0]) / 2,
    y: (a[1] + b[1]) / 2,
    distance: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
  };
}

export function useInkNavigation(
  view: RefObject<HTMLDivElement | null>,
  zoom: number,
  setZoom: (z: number) => void,
) {
  const fingers = useRef(new Map<number, Point>());
  const pinch = useRef<{
    first: ReturnType<typeof describe>;
    zoom: number;
    left: number;
    top: number;
    x: number;
    y: number;
  } | null>(null);
  const lastPen = useRef(-Infinity);
  const lastPenAt = useRef<Point>([NaN, NaN]);

  function pen(e: Input) {
    if (e.pointerType !== "pen") return;
    lastPen.current = performance.now();
    lastPenAt.current = [e.clientX, e.clientY];
    fingers.current.clear();
    pinch.current = null;
  }
  function start(e: Input) {
    const touches = fingers.current;
    if (e.pointerType !== "touch") return "normal";
    // Some Android pens (Xiaomi/Redmi among them) hover as a pen but touch down as a finger.
    // A touch right where the pen was just hovering is that pen, not a palm.
    const [px, py] = lastPenAt.current;
    if (performance.now() - lastPen.current < 450 && Math.hypot(e.clientX - px, e.clientY - py) < 40) return "stylus";
    if (
      Math.max(e.width, e.height) > 45 ||
      performance.now() - lastPen.current < 450 ||
      touches.size >= 2 ||
      !view.current
    )
      return "ignore";
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) return "normal";
    const [a, b] = touches.values();
    const first = describe(a, b);
    const sheet = e.currentTarget.getBoundingClientRect();
    pinch.current = {
      first,
      zoom,
      left: view.current.scrollLeft,
      top: view.current.scrollTop,
      x: first.x - sheet.left,
      y: first.y - sheet.top,
    };
    return "pinch";
  }
  function move(e: Input) {
    const touches = fingers.current;
    if (e.pointerType !== "touch" || !touches.has(e.pointerId)) return false;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    const start = pinch.current,
      container = view.current;
    if (!start || !container) return false;
    const [a, b] = touches.values();
    if (!b) return true;
    const now = describe(a, b);
    const next = Math.max(
      100,
      Math.min(200, Math.round((start.zoom * now.distance) / start.first.distance)),
    );
    const delta = next / start.zoom - 1;
    setZoom(next);
    requestAnimationFrame(() => {
      container.scrollTo(
        start.left + start.first.x - now.x + start.x * delta,
        start.top + start.first.y - now.y + start.y * delta,
      );
    });
    return true;
  }
  function end(e: Input) {
    fingers.current.delete(e.pointerId);
    if (!fingers.current.size) pinch.current = null;
  }
  return { pen, start, move, end };
}
