"use client";
import type { Stroke } from "@/lib/reader-types";
import { paint } from "@/lib/ink-tools";
import { requestReader } from "./reader-controls";

type Box = { x: number; y: number; width: number; height: number };

/** Maps a point on the page as shown (0..1 from the top left) into PDF space, honouring /Rotate. */
function toPdf([u, v]: [number, number], box: Box, angle: number): [number, number] {
  const { x, y, width: w, height: h } = box;
  switch (((angle % 360) + 360) % 360) {
    case 90: return [x + v * w, y + u * h];
    case 180: return [x + (1 - u) * w, y + v * h];
    case 270: return [x + (1 - v) * w, y + (1 - u) * h];
    default: return [x + u * w, y + (1 - v) * h];
  }
}

function colour(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
}

/**
 * Builds the PDF with the reader's own ink burned in as vector strokes, plus any pages added
 * after the PDF, and saves it. Text in the original stays selectable.
 */
export async function annotatedPdf({ id, owner, pages, title }: { id: string; owner: string; pages: number; title?: string }) {
  const [{ PDFDocument, rgb, LineCapStyle }, { url }, { pages: marks }] = await Promise.all([
    import("pdf-lib"),
    requestReader({ action: "open", id }, owner) as Promise<{ url: string }>,
    requestReader({ action: "marks", id }, owner) as Promise<{ pages: { page: number; value: unknown }[] }>,
  ]);
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not download the PDF. Try again.");
  const doc = await PDFDocument.load(await response.arrayBuffer(), { ignoreEncryption: true });
  const own = doc.getPageCount();
  if (!own) throw new Error("This PDF has no pages.");
  const last = doc.getPage(own - 1);
  const size = last.getCropBox();
  const turned = last.getRotation().angle % 180 !== 0;
  for (let n = own + 1; n <= pages; n++)
    doc.addPage(turned ? [size.height, size.width] : [size.width, size.height]);
  for (const { page: n, value } of marks) {
    if (!Array.isArray(value) || n < 1 || n > doc.getPageCount()) continue;
    const sheet = doc.getPage(n - 1);
    const box = sheet.getCropBox();
    const angle = sheet.getRotation().angle;
    for (const line of value as Stroke[]) {
      if (!line?.points?.length) continue;
      const look = paint(line);
      const points = line.points.map((point) => toPdf(point, box, angle));
      if (points.length === 1) points.push(points[0]);
      // drawSvgPath flips y, so the path carries negated PDF y values.
      const path = points.map(([px, py], i) => (i ? "L" : "M") + px.toFixed(2) + " " + (-py).toFixed(2)).join(" ");
      const [r, g, b] = colour(look.stroke);
      sheet.drawSvgPath(path, {
        x: 0, y: 0,
        borderColor: rgb(r, g, b),
        borderWidth: (look.strokeWidth * (box.width + box.height)) / 2000,
        borderOpacity: look.opacity,
        borderLineCap: LineCapStyle.Round,
      });
    }
  }
  const bytes = await doc.save();
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  const name = (title || "Study Atlas").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 120) || "Study Atlas";
  link.download = name + " (annotated).pdf";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}
