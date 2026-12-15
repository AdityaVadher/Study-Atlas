// Some browsers report the secondary button only on release.
export function penButton(e: Pick<PointerEvent, "type" | "pointerType" | "button" | "buttons">) {
  return e.pointerType === "pen" && e.type !== "pointercancel" &&
    ((e.buttons & 2) !== 0 || (e.button === 2 && (e.type === "pointerdown" || e.type === "pointerup")));
}
