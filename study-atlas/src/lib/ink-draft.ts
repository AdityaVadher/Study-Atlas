import type { Stroke } from "./reader-types";

export type InkSnapshot = { revision: string | null; value: Stroke[] };
export type InkDraft = { base: InkSnapshot; value: Stroke[] };

export function sameInk(a: Stroke[], b: Stroke[]) {
  return (
    a.length === b.length &&
    a.every(
      (stroke, i) =>
        stroke.tool === b[i].tool &&
        stroke.colour === b[i].colour &&
        stroke.width === b[i].width &&
        JSON.stringify(stroke.points) === JSON.stringify(b[i].points),
    )
  );
}

// Erasing or undoing can change the base. Only merge when both edits preserved the common base.
export function combineInk(draft: InkDraft, cloud: InkSnapshot) {
  const base = draft.base.value;
  if (
    !sameInk(base, draft.value.slice(0, base.length)) ||
    !sameInk(base, cloud.value.slice(0, base.length))
  )
    return null;
  const additions = draft.value.slice(base.length);
  const remote = cloud.value.slice(base.length);
  let shared = 0;
  while (
    shared < Math.min(additions.length, remote.length) &&
    sameInk([additions[shared]], [remote[shared]])
  )
    shared++;
  return cloud.value.concat(additions.slice(shared));
}
