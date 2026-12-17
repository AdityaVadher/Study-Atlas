import type { Rect } from "@/components/reader-flow";

/** An image clipped from a document and placed on a page of a handwritten note. */
export type NoteClip = {
  id: string;
  documentId: string;
  page: number;
  rect: Rect;
  src: string;
  sourceId: string | null;
  sourcePage: number | null;
  sourceRect: Rect | null;
};
/** A clip cut from a page, before it lands in a note. */
export type NewClip = { src: string; width: number; height: number; page: number; rect: Rect };
export type LinkedNote = { id: string; title: string; pages: number; background?: string | null };

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** Where a dropped clip sits on a note page, in 0..1 page coordinates. */
export function placeClip(clip: NewClip, page: DOMRect, at?: { x: number; y: number }): Rect {
  const width = clamp(Math.min(clip.width, 320) / page.width, 0.15, 0.8);
  const height = Math.min(0.9, width * (clip.height / clip.width) * (page.width / page.height));
  const cx = at ? (at.x - page.left) / page.width : 0.1 + width / 2;
  const cy = at ? (at.y - page.top) / page.height : 0.08 + height / 2;
  return [clamp(cx - width / 2, 0, 1 - width), clamp(cy - height / 2, 0, 1 - height), width, height];
}
