import type { Stroke } from "./reader-types";

export type Presets = {
  colours: string[];
  widths: number[];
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
