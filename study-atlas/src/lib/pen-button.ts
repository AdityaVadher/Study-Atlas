type PenEvent = Pick<PointerEvent, "type" | "pointerType" | "pointerId" | "button" | "buttons">;

export function penButton(e: PenEvent, hover: { current: number | null }) {
  if (e.pointerType !== "pen") return false;

  // Tab S9 FE+ Chrome sends move-only 0 → 1 → 0 while hovering.
  // A real pointerdown disarms this path before the first writing move.
  const move = e.type === "pointermove" && e.button === -1;
  const hoverPress = move && hover.current === e.pointerId && e.buttons === 1;
  hover.current = move && (e.buttons === 0 || hoverPress) ? e.pointerId : null;

  if (e.type === "pointermove") return hoverPress || (e.buttons & 2) !== 0;
  return (e.type === "pointerdown" || e.type === "pointerup") &&
    (e.button === 2 || (e.buttons & 2) !== 0);
}
