"use client";

import "./card-focus.css";
import { Star, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { reviewRatings, type StudyCardRecord } from "@/lib/types";

/* Stars stay on this device, per signed-in owner; nothing is sent to the server. */
const STAR_EVENT = "study-atlas:stars";
const starKey = (owner: string) => `study-atlas:starred-cards:${owner}`;

function subscribeStars(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STAR_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STAR_EVENT, onChange);
  };
}

export function useStarredCards(owner: string) {
  const raw = useSyncExternalStore(
    subscribeStars,
    () => { try { return window.localStorage.getItem(starKey(owner)) ?? ""; } catch { return ""; } },
    () => "",
  );
  const starred = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(raw || "[]");
      return new Set<string>(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
    } catch { return new Set<string>(); }
  }, [raw]);
  const toggle = useCallback((cardId: string) => {
    const next = new Set(starred);
    if (!next.delete(cardId)) next.add(cardId);
    try { window.localStorage.setItem(starKey(owner), JSON.stringify([...next])); } catch { /* storage unavailable */ }
    window.dispatchEvent(new Event(STAR_EVENT));
  }, [owner, starred]);
  return { starred, toggle };
}

export function StarButton({ starred, onToggle, className }: { starred: boolean; onToggle: () => void; className?: string }) {
  return (
    <button type="button" className={className ? "card-star " + className : "card-star"}
      aria-pressed={starred} aria-label="Star this card" title={starred ? "Starred" : "Star this card"}
      onClick={onToggle}>
      <Star aria-hidden size={19} fill={starred ? "currentColor" : "none"} />
    </button>
  );
}

const SHORT_SWIPE = 0.25;
const LONG_SWIPE = 0.55;
const DOUBLE_TAP_MS = 320;
const TAP_SLOP = 8;
const FLING_MS = 180;

/** Which grade a drag of `ratio` (offset / card width) would apply. */
function gradeFor(ratio: number) {
  const value = ratio >= LONG_SWIPE ? 4 : ratio >= SHORT_SWIPE ? 3 : ratio <= -LONG_SWIPE ? 1 : ratio <= -SHORT_SWIPE ? 2 : 0;
  return reviewRatings.find(option => option.value === value) ?? null;
}

export function CardFocus({ card, revealed, busy, context, starred, intervalFor, onReveal, onHide, onGrade, onToggleStar, onClose }: {
  card: StudyCardRecord;
  revealed: boolean;
  busy: boolean;
  context: string;
  starred: boolean;
  intervalFor: (rating: number) => string | null;
  onReveal: () => void;
  onHide: () => void;
  onGrade: (rating: number) => void;
  onToggleStar: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ at: number; wasRevealed: boolean } | null>(null);
  const [dx, setDx] = useState(0);
  const [span, setSpan] = useState(1);
  const [leaving, setLeaving] = useState<1 | -1 | null>(null);
  const [shownId, setShownId] = useState(card.id);
  if (shownId !== card.id) { setShownId(card.id); setLeaving(null); setDx(0); }

  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (el && !el.open) el.showModal();
    return () => previous?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { pane.current?.focus({ preventScroll: true }); }, [card.id]);

  const ratio = dx / span;
  const pending = gradeFor(ratio);
  const verdict = Math.abs(dx) > 16 ? (revealed ? pending : null) : null;
  const needsReveal = !revealed && Math.abs(dx) > 16;

  function finish(offset: number) {
    const grade = gradeFor(offset / span);
    if (!revealed || !grade || busy) { setDx(0); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setDx(0); onGrade(grade.value); return; }
    setLeaving(offset > 0 ? 1 : -1);
    window.setTimeout(() => onGrade(grade.value), FLING_MS);
  }

  function onPointerUp(event: React.PointerEvent) {
    const state = drag.current;
    drag.current = null;
    if (!state) return;
    if (state.moved) { finish(event.clientX - state.x); return; }
    setDx(0);
    const now = event.timeStamp;
    const previous = lastTap.current;
    if (previous && now - previous.at < DOUBLE_TAP_MS) {
      lastTap.current = null;
      if (previous.wasRevealed) onHide();
      return;
    }
    lastTap.current = { at: now, wasRevealed: revealed };
    if (!revealed) onReveal();
  }

  const tilt = leaving ? leaving * 14 : Math.max(-14, Math.min(14, ratio * 22));
  const shift = leaving ? `${leaving * 125}%` : `${dx}px`;

  return (
    <dialog ref={dialog} className="card-focus" aria-label="Focus cards" onClose={onClose}>
      <div key={card.id} ref={pane} className="card-focus-card" tabIndex={-1} data-leaving={leaving ? "true" : undefined}
        data-dragging={dx !== 0 ? "true" : undefined}
        style={{ transform: `translateX(${shift}) rotate(${tilt}deg)`, opacity: leaving ? 0 : undefined }}
        onPointerDown={event => {
          if (leaving || event.button !== 0 || (event.target as HTMLElement).closest("button,a")) return;
          drag.current = { x: event.clientX, moved: false };
          setSpan(event.currentTarget.offsetWidth || 1);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          const state = drag.current;
          if (!state) return;
          const offset = event.clientX - state.x;
          if (!state.moved && Math.abs(offset) > TAP_SLOP) state.moved = true;
          if (state.moved) setDx(offset);
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; setDx(0); }}>
        <header className="card-focus-bar">
          <button type="button" className="card-focus-close" aria-label="Close focus cards" title="Close (Esc)" onClick={onClose}>
            <X aria-hidden size={20} />
          </button>
          <p>{context}</p>
          <StarButton starred={starred} onToggle={onToggleStar} />
        </header>
        <div className="card-focus-body">
          <div className="card-focus-text">
            <h2 id="focus-question" data-long={card.prompt.length > 120 || card.prompt.includes("\n")}>{card.prompt}</h2>
            {revealed && (
              <div id="focus-answer">
                <p>{card.answer}</p>
                {card.explanation && <p>{card.explanation}</p>}
              </div>
            )}
          </div>
        </div>
        <p className="card-focus-hint" aria-hidden="true">
          {revealed ? "Swipe right for Good or Easy, left for Hard or Again · double tap to hide" : "Tap to show the answer"}
        </p>
        <div className="card-focus-verdict" data-side={verdict ? (ratio > 0 ? "right" : "left") : needsReveal ? "wait" : undefined}
          data-grade={verdict?.value} aria-hidden="true">
          {verdict ? <><strong>{verdict.label}</strong><small>{intervalFor(verdict.value)}</small></> : needsReveal ? <strong>Tap to reveal first</strong> : null}
        </div>
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {revealed ? "Answer: " + card.answer + ". Press 1 Again, 2 Hard, 3 Good, 4 Easy." : "Question: " + card.prompt + ". Press Space to reveal."}
      </span>
    </dialog>
  );
}
