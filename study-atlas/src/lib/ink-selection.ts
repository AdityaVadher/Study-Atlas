import type { Stroke } from "./reader-types";

export type Point = Stroke["points"][number];

export function bounds(lines: Stroke[], selection: number[]) {
  let left = 1,
    right = 0,
    top = 1,
    bottom = 0;
  for (const i of selection) {
    for (const [x, y] of lines[i].points) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return { left, right, top, bottom };
}

export function enclosed(lines: Stroke[], path: Point[]) {
  if (path.length < 3) return [];
  let left = 1,
    right = 0,
    top = 1,
    bottom = 0;
  for (const [x, y] of path) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  function inside([x, y]: Point) {
    if (x < left || x > right || y < top || y > bottom) return false;
    let odd = false;
    let [a, b] = path[path.length - 1];
    for (const [c, d] of path) {
      if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) odd = !odd;
      a = c;
      b = d;
    }
    return odd;
  }
  return lines.flatMap((line, i) => (line.points.every(inside) ? [i] : []));
}

// Constrain the group as a unit, preserving spacing even against page edges.
export function transform(lines: Stroke[], selection: number[], dx: number, dy: number, factor = 1) {
  const { left, right, top, bottom } = bounds(lines, selection);
  const w = right - left,
    h = bottom - top;
  const scale = Math.min(factor, 1 / Math.max(w, h));
  const x = Math.max(0, Math.min(1 - w * scale, left + dx + (w * (1 - scale)) / 2));
  const y = Math.max(0, Math.min(1 - h * scale, top + dy + (h * (1 - scale)) / 2));
  const result = lines.slice();
  for (const i of selection) {
    result[i] = {
      ...lines[i],
      points: lines[i].points.map(([u, v]) => [
        Math.min(1, x + (u - left) * scale),
        Math.min(1, y + (v - top) * scale),
      ]),
    };
  }
  return result;
}
