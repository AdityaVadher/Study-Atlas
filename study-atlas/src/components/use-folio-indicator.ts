import { useLayoutEffect, useRef } from "react";

// Route transitions can remount AppNav. Remember just the previous route key,
// never the detached element or any subject from a student's workspace.
let lastPage: string | undefined;

// Animate only the highlight. Labels, hit targets and focus rings never move.
export function useFolioIndicator(selection: string | undefined) {
  const group = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const next = group.current?.querySelector<HTMLElement>(
      ':scope > :is([aria-current="page"], [aria-pressed="true"])'
    ) ?? null;
    let last = previous.current;
    if (group.current?.classList.contains("atlas-links")) {
      if (!last && lastPage) {
        last = group.current.querySelector<HTMLElement>(`[data-page="${CSS.escape(lastPage)}"]`);
      }
      lastPage = next?.dataset.page;
    }
    previous.current = next;
    if (!next || !last?.isConnected || last === next ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = last.getBoundingClientRect();
    const to = next.getBoundingClientRect();
    if (!to.width || !from.width || !next.animate) return;
    // Some older browsers animate the entire button if pseudoElement is unsupported.
    if (typeof KeyframeEffect === "undefined" || !("pseudoElement" in KeyframeEffect.prototype)) return;
    const animation = next.animate([
      { transform: `translate(${from.x-to.x}px, ${from.y-to.y}px) scaleX(${from.width/to.width})` },
      { transform: "none" },
    ], { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)", pseudoElement: "::before" });
    return () => animation.cancel();
  }, [selection]);
  return group;
}
