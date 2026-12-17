"use client";

import { useEffect } from "react";

const MAX_PULL = 24;
const RESISTANCE = 160;
const SETTLE_MS = 300;
const IDLE_MS = 140;

/** Rubber-band offset: grows with the raw drag but flattens out toward MAX_PULL. */
const rubber = (raw: number) => MAX_PULL * (1 - Math.exp(-raw / RESISTANCE));

/** True when something under the pointer scrolls on its own, or a modal is open. */
function innerScrolls(start: EventTarget | null) {
  if (document.querySelector("dialog[open]")) return true;
  for (let el = start instanceof Element ? start : null; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
    if (el.scrollHeight > el.clientHeight + 1) return true;
  }
  return false;
}

function pageEdge() {
  const root = document.documentElement;
  const atTop = window.scrollY <= 0;
  const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= root.scrollHeight - 1;
  return { atTop, atBottom };
}

/**
 * Past the top or bottom of the page, the content gives a little and springs back,
 * so the end is noticeable. Passive listeners only; nothing moves at rest.
 */
export function useEdgePullback(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let targets: HTMLElement[] = [];
    let raw = 0;
    let dir: 1 | -1 = 1;
    let frame = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let touchAnchor: number | null = null;

    function apply() {
      frame = 0;
      const offset = raw ? dir * rubber(raw) : 0;
      for (const el of targets) {
        el.style.transition = "none";
        el.style.transform = offset ? `translate3d(0, ${offset.toFixed(1)}px, 0)` : "";
      }
    }
    function pull(amount: number, direction: 1 | -1) {
      if (!targets.length || dir !== direction) { raw = 0; }
      if (!targets.length) targets = [...document.querySelectorAll<HTMLElement>("#atlas-main, .atlas-footer")];
      if (settle) { clearTimeout(settle); settle = undefined; }
      dir = direction;
      raw = Math.max(0, raw + amount);
      if (!frame) frame = requestAnimationFrame(apply);
    }
    function release() {
      if (idle) { clearTimeout(idle); idle = undefined; }
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      raw = 0;
      touchAnchor = null;
      const els = targets;
      targets = [];
      if (!els.length) return;
      for (const el of els) {
        el.style.transition = `transform ${SETTLE_MS}ms cubic-bezier(.2, .8, .2, 1)`;
        el.style.transform = "";
      }
      settle = setTimeout(() => { for (const el of els) el.style.transition = ""; settle = undefined; }, SETTLE_MS + 40);
    }

    function onWheel(event: WheelEvent) {
      if (reduce.matches || event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      const { atTop, atBottom } = pageEdge();
      const up = event.deltaY < 0;
      if (!(up ? atTop : atBottom) || innerScrolls(event.target)) { if (raw) release(); return; }
      // Pulling down at the top moves the page down; pushing up at the bottom moves it up.
      pull(Math.abs(event.deltaY) * 0.6, up ? 1 : -1);
      if (idle) clearTimeout(idle);
      idle = setTimeout(release, IDLE_MS);
    }
    function onTouchStart() { touchAnchor = null; }
    let lastY = 0;
    function onTouchMove(event: TouchEvent) {
      const touch = event.touches[0];
      if (reduce.matches || event.touches.length !== 1 || !touch) return;
      const y = touch.clientY;
      const step = y - lastY;
      lastY = y;
      const { atTop, atBottom } = pageEdge();
      const down = y > (touchAnchor ?? y);
      const edge = down ? atTop : atBottom;
      if (!edge || innerScrolls(event.target)) { if (raw) release(); touchAnchor = null; return; }
      if (touchAnchor === null) touchAnchor = y - step;
      const total = Math.abs(y - touchAnchor);
      if (total < 1) return;
      raw = 0;
      pull(total, y > touchAnchor ? 1 : -1);
    }
    function onTouchFirst(event: TouchEvent) { lastY = event.touches[0]?.clientY ?? 0; onTouchStart(); }

    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchFirst, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", release, { passive: true });
    window.addEventListener("touchcancel", release, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchFirst);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", release);
      window.removeEventListener("touchcancel", release);
      if (idle) clearTimeout(idle);
      if (settle) clearTimeout(settle);
      if (frame) cancelAnimationFrame(frame);
      for (const el of targets) { el.style.transition = ""; el.style.transform = ""; }
    };
  }, [enabled]);
}
