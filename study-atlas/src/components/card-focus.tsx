"use client";

import "./card-focus.css";
import { ChevronLeft, ChevronRight, Star, X } from "lucide-react";
import { McqBody } from "./mcq-body";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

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

const DOUBLE_TAP_MS = 320;
const TAP_SLOP = 8;
const SWIPE_MIN = 60;

/** A nudge asks for a grade first: `n` flips the data-nudge parity so the CSS animation restarts. */
export type Nudge = { n: number; msg: string };
/** A snapshot of the card being tucked away while the next one rises. */
export type Ghost = { id: number; dir: 1 | -1; prompt: string; answer: string | null };

export const nudgeAttr = (nudge: Nudge | null) => (nudge ? (nudge.n % 2 ? "a" : "b") : undefined);

export function CardArrow({ dir, disabled, onClick }: { dir: 1 | -1; disabled?: boolean; onClick: () => void }) {
  const Icon = dir < 0 ? ChevronLeft : ChevronRight;
  return (
    <button type="button" className="card-arrow" aria-label={dir < 0 ? "Previous card" : "Next card"}
      title={dir < 0 ? "Previous card (←)" : "Next card (→)"} disabled={disabled} onClick={onClick}>
      <Icon aria-hidden size={20} />
    </button>
  );
}

/** Compact grade pills. Choosing one only selects it; Next submits. */
export function GradeButtons({ selected, readOnly, busy, intervalFor, onSelect, firstRef }: {
  selected: number | null;
  readOnly: boolean;
  busy: boolean;
  intervalFor: (rating: number) => string | null;
  onSelect: (rating: number) => void;
  firstRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <>
      {reviewRatings.map(option => {
        const interval = readOnly ? null : intervalFor(option.value);
        return (
          <button type="button" key={option.value} ref={option.value === 1 ? firstRef : undefined}
            aria-pressed={selected === option.value} aria-keyshortcuts={option.key}
            title={option.label + " (" + option.key + ")"} disabled={readOnly || busy}
            data-grade={option.value} onClick={() => onSelect(option.value)}>
            <span>{option.label}<kbd aria-hidden="true">{option.key}</kbd></span>
            {interval && <small className="recall-interval" aria-hidden="true">{interval}</small>}
          </button>
        );
      })}
    </>
  );
}

/** The card that was just on top, sinking away while the next one comes up. */
export function CardGhost({ ghost, variant }: { ghost: Ghost; variant: "recall" | "focus" }) {
  return (
    <div className={(variant === "focus" ? "card-focus-card" : "recall-card") + " card-ghost"} data-dir={ghost.dir} aria-hidden="true">
      <div className="card-ghost-body">
        <p className="card-ghost-q">{ghost.prompt}</p>
        {ghost.answer && <p className="card-ghost-a">{ghost.answer}</p>}
      </div>
    </div>
  );
}

/** Horizontal touch swipes only: left = next, right = previous. Mouse never swipes. */
export function useSwipe(onNext: () => void, onPrev: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (event: React.TouchEvent) => {
      const touch = event.touches[0];
      start.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd: (event: React.TouchEvent) => {
      const from = start.current;
      const touch = event.changedTouches[0];
      start.current = null;
      if (!from || !touch) return;
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      // Only when sideways movement clearly dominates, so a long answer still scrolls.
      if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? onNext : onPrev)();
    },
    onTouchCancel: () => { start.current = null; },
  };
}

export function CardFocus({ card, revealed, readOnly, grade, canPrev, busy, nudge, ghost, context, starred, tags, chosen, intervalFor, onChoose, onReveal, onHide, onSelect, onNext, onPrev, onToggleStar, onClose }: {
  card: StudyCardRecord;
  revealed: boolean;
  readOnly: boolean;
  grade: number | null;
  canPrev: boolean;
  busy: boolean;
  nudge: Nudge | null;
  ghost: Ghost | null;
  context: string;
  starred: boolean;
  /** Tag strip, when tagging is on. */
  tags: React.ReactNode;
  /** MCQ option picked on this card. */
  chosen: string | null;
  intervalFor: (rating: number) => string | null;
  onChoose: (letter: string) => void;
  onReveal: () => void;
  onHide: () => void;
  onSelect: (rating: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleStar: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ at: number; wasRevealed: boolean } | null>(null);
  const swipe = useSwipe(onNext, onPrev);

  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (el && !el.open) el.showModal();
    return () => previous?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { pane.current?.focus({ preventScroll: true }); }, [card.id]);

  function onPointerUp(event: React.PointerEvent) {
    const state = press.current;
    press.current = null;
    if (!state || state.moved || readOnly || card.mcq) return;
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

  return (
    <dialog ref={dialog} className="card-focus" aria-label="Focus cards" onClose={onClose}>
      <div className="card-focus-deck">
        <CardArrow dir={-1} disabled={!canPrev} onClick={onPrev} />
        <div className="card-focus-cell">
          {ghost && <CardGhost ghost={ghost} variant="focus" />}
          <div key={card.id} ref={pane} className="card-focus-card" tabIndex={-1} data-shuffle={ghost?.dir}
            data-nudge={nudgeAttr(nudge)} {...swipe}
            onPointerDown={event => {
              if (event.button !== 0 || (event.target as HTMLElement).closest("button,a,summary")) return;
              press.current = { x: event.clientX, y: event.clientY, moved: false };
            }}
            onPointerMove={event => {
              const state = press.current;
              if (state && Math.hypot(event.clientX - state.x, event.clientY - state.y) > TAP_SLOP) state.moved = true;
            }}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { press.current = null; }}>
            <header className="card-focus-bar">
              <button type="button" className="card-focus-close" aria-label="Close focus cards" title="Close (Esc)" onClick={onClose}>
                <X aria-hidden size={20} />
              </button>
              <p>{context}</p>
              <StarButton starred={starred} onToggle={onToggleStar} />
            </header>
            <div className="card-focus-body">
              <div className="card-focus-text">
                {card.mcq
                  ? <McqBody card={card} chosen={chosen} revealed={revealed} disabled={readOnly || busy} onChoose={onChoose} questionId="focus-question" />
                  : <h2 id="focus-question" data-long={card.prompt.length > 120 || card.prompt.includes("\n")}>{card.prompt}</h2>}
                {revealed && !card.mcq && (
                  <div id="focus-answer">
                    <p>{card.answer}</p>
                    {card.explanation && <p>{card.explanation}</p>}
                  </div>
                )}
              </div>
            </div>
            {tags}
            {revealed ? (
              <div className="card-focus-actions card-grades" data-nudge={nudgeAttr(nudge)}>
                <GradeButtons selected={grade} readOnly={readOnly} busy={busy} intervalFor={intervalFor} onSelect={onSelect} />
              </div>
            ) : (
              <p className="card-focus-hint" data-nudge={nudgeAttr(nudge)}>{card.mcq ? "Tap an option to answer" : "Tap to show the answer"}</p>
            )}
          </div>
        </div>
        <CardArrow dir={1} onClick={onNext} />
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {revealed ? "Answer: " + card.answer + ". Press 1 Again, 2 Hard, 3 Good, 4 Easy." : "Question: " + card.prompt + ". Press Space to reveal."}
      </span>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{nudge?.msg ?? ""}</span>
    </dialog>
  );
}
