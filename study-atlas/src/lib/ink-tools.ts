import type { Stroke } from "./reader-types";

export type Presets = {
  colours: string[];
  widths: number[];
  favourites?: number[];
  pressure?: boolean;
  smoothing?: boolean;
  penOnly?: boolean;
  colour: number;
  width: number;
};
export type Toolbox = Record<Stroke["tool"], Presets>;
export const defaults: Toolbox = {
  Pen: {
    colours: ["#19212e", "#2563eb", "#e13853"],
    widths: [1.2, 2.4, 5],
    colour: 1,
    width: 1,
  },
  Highlight: {
    colours: ["#ffdc00", "#25dd8a", "#ff619a"],
    widths: [10, 20, 32],
    colour: 0,
    width: 1,
  },
};

export function loadTools(key: string): Toolbox {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    for (const tool of ["Pen", "Highlight"] as const) {
      const p: Presets = saved[tool];
      if (
        (p.favourites !== undefined && (!Array.isArray(p.favourites) || p.favourites.length > 9 ||
          !p.favourites.every(n => Number.isInteger(n) && n >= 0 && n < 9))) ||
        ![0, 1, 2].includes(p.colour) ||
        ![0, 1, 2].includes(p.width) ||
        !Array.isArray(p.colours) ||
        p.colours.length !== 3 ||
        !p.colours.every(
          (c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c),
        ) ||
        !Array.isArray(p.widths) ||
        p.widths.length !== 3 ||
        !p.widths.every(
          (w) =>
            typeof w === "number" &&
            (tool === "Pen" ? w >= 0.5 && w <= 10 : w >= 4 && w <= 48),
        )
      )
        return defaults;
    }
    return saved;
  } catch {
    return defaults;
  }
}
export function selectedInk(p: Presets) {
  return { colour: p.colours[p.colour], width: p.widths[p.width] };
}
export function paint(line: Omit<Stroke, "points">) {
  const pen = line.tool === "Pen";
  return {
    stroke: line.colour ?? (pen ? "#003e91" : "#ffdc00"),
    strokeWidth: line.width ?? (pen ? 2.4 : 20),
    opacity: pen ? 1 : 0.38,
  };
}

// Hit-test segments in screen pixels, including fast strokes with few samples.
export function hitStroke(
  lines: Stroke[],
  x: number,
  y: number,
  width: number,
  height: number,
) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    const radius =
      7 + (paint(line).strokeWidth * Math.max(width, height)) / 2000;
    let ax = line.points[0][0] * width,
      ay = line.points[0][1] * height;
    for (const [u, v] of line.points) {
      const bx = u * width,
        by = v * height,
        dx = bx - ax,
        dy = by - ay;
      const t = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)),
      );
      if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= radius) return i;
      ax = bx;
      ay = by;
    }
  }
  return -1;
}

type Point = Stroke["points"][number];
export type EraserMode = "Stroke" | "Precision";

// Clip an ink segment against the eraser's swept disk, in screen pixels.
// The disk sweeps a rectangle with a semicircle at each end.
function erasedInterval(a: Point, b: Point, from: Point, to: Point, radius: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  let first = Infinity, last = -Infinity;
  function include(start: number, end: number) {
    if (start > end || end < 0 || start > 1) return;
    first = Math.min(first, Math.max(0, start));
    last = Math.max(last, Math.min(1, end));
  }
  function disk(center: Point) {
    const x = center[0] - a[0], y = center[1] - a[1];
    if (!length) {
      if (Math.hypot(x, y) <= radius) include(0, 1);
      return;
    }
    const along = (x * dx + y * dy) / length;
    const distance = (x * dy - y * dx) / length;
    if (Math.abs(distance) > radius) return;
    const half = Math.sqrt(radius ** 2 - distance ** 2);
    include((along - half) / length, (along + half) / length);
  }
  disk(from);
  const sx = to[0] - from[0], sy = to[1] - from[1];
  const sweep = Math.hypot(sx, sy);
  if (sweep) {
    disk(to);
    let enter = 0, exit = 1;
    function clip(origin: number, delta: number, low: number, high: number) {
      if (!delta) {
        if (origin < low || origin > high) exit = -1;
        return;
      }
      const t1 = (low - origin) / delta, t2 = (high - origin) / delta;
      enter = Math.max(enter, Math.min(t1, t2));
      exit = Math.min(exit, Math.max(t1, t2));
    }
    const x = a[0] - from[0], y = a[1] - from[1];
    clip(x * sx + y * sy, dx * sx + dy * sy, 0, sweep ** 2);
    clip(x * sy - y * sx, dx * sy - dy * sx, -radius * sweep, radius * sweep);
    include(enter, exit);
  }
  return first <= last ? { first, last } : null;
}

export function eraseSweep(
  lines: Stroke[], from: Point, to: Point, width: number, height: number, mode: EraserMode,
) {
  const result: Stroke[] = [];
  let changed = false;
  for (const line of lines) {
    const radius = (mode === "Precision" ? 5 : 7) +
      paint(line).strokeWidth * Math.max(width, height) / 2000;
    const left = Math.min(from[0], to[0]) - radius;
    const right = Math.max(from[0], to[0]) + radius;
    const top = Math.min(from[1], to[1]) - radius;
    const bottom = Math.max(from[1], to[1]) + radius;
    const points = line.points;
    let start = 0;
    let edge: Point | undefined;
    for (let i = 1; i < Math.max(2, points.length); i++) {
      const a = points[i - 1], b = points[i] ?? a;
      const ax = a[0] * width, ay = a[1] * height;
      const bx = b[0] * width, by = b[1] * height;
      if (Math.max(ax, bx) < left || Math.min(ax, bx) > right ||
          Math.max(ay, by) < top || Math.min(ay, by) > bottom) continue;
      const cut = erasedInterval([ax, ay], [bx, by], from, to, radius);
      if (!cut || (mode === "Precision" && cut.first === cut.last)) continue;
      changed = true;
      if (mode === "Stroke") {
        start = points.length;
        break;
      }
      const interpolate = (t: number): Point => [
        a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
      ];
      const part = points.slice(start, i);
      if (edge) part.unshift(edge);
      if (cut.first > 0) part.push(interpolate(cut.first));
      if (part.length >= 2) result.push({ ...line, points: part });
      edge = cut.last < 1 ? interpolate(cut.last) : undefined;
      start = i;
    }
    if (!start) result.push(line);
    else if (start < points.length) {
      const tail = points.slice(start);
      if (edge) tail.unshift(edge);
      if (tail.length >= 2) result.push({ ...line, points: tail });
    }
  }
  return changed ? result : lines;
}

export type Shape = "Freehand" | "Line" | "Rectangle" | "Ellipse";

export function shapePoints(kind: Exclude<Shape, "Freehand">, a: Point, b: Point): Point[] {
  if (kind === "Line") return [a,b];
  if (kind === "Rectangle") return [a,[b[0],a[1]],b,[a[0],b[1]],a];
  const points = Array.from({ length: 64 }, (_, i): Point => {
    const angle = i * Math.PI / 32;
    return [
      a[0] + (b[0]-a[0]) * (.5 + .5*Math.cos(angle)),
      a[1] + (b[1]-a[1]) * (.5 + .5*Math.sin(angle)),
    ];
  });
  return [...points, points[0]];
}

// Filter small fluctuations. Leave sharp turns and the endpoints intact.
export function smoothInk(points: Point[]): Point[] {
  return points.map((p,i) => {
    const a = points[i-1], b = points[i+1];
    if (!a || !b || (p[0]-a[0])*(b[0]-p[0]) + (p[1]-a[1])*(b[1]-p[1]) <= 0) return p;
    return [(a[0]+2*p[0]+b[0])/4, (a[1]+2*p[1]+b[1])/4];
  });
}

export function pressureWidth(width: number, pressure: number) {
  return Math.max(.5, Math.round(width * (.55 + .9 * pressure) * 100) / 100);
}
