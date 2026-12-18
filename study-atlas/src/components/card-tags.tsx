"use client";

import "./card-tags.css";
import { useSyncExternalStore } from "react";

import type { CardRank } from "@/lib/types";

/* Shown unless turned off in the review settings; the choice stays on this device. */
const TAGS_KEY = "study-atlas-card-tags";
const TAGS_EVENT = "study-atlas:card-tags";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(TAGS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(TAGS_EVENT, onChange);
  };
}

export function useCardTags() {
  const shown = useSyncExternalStore(
    subscribe,
    () => { try { return window.localStorage.getItem(TAGS_KEY) !== "off"; } catch { return true; } },
    () => true,
  );
  function setShown(next: boolean) {
    try { window.localStorage.setItem(TAGS_KEY, next ? "on" : "off"); } catch { /* storage unavailable */ }
    window.dispatchEvent(new Event(TAGS_EVENT));
  }
  return { shown, setShown };
}

const tags: { rank: CardRank; hint: string }[] = [
  { rank: "S", hint: "Super card" },
  { rank: "A", hint: "High priority" },
  { rank: "B", hint: "Important" },
  { rank: "C", hint: "Supporting" },
];

/** S/A/B/C on the card face. Tapping the current tag clears it. */
export function CardTags({ rank, onTag }: { rank: CardRank; onTag: (rank: CardRank) => void }) {
  const current = tags.find(tag => tag.rank === rank);
  return (
    <div className="card-tags" role="group" aria-label="Tag this card">
      <span aria-hidden="true">{current?.hint ?? "Tag"}</span>
      {tags.map(tag => (
        <button key={tag.rank} type="button" aria-pressed={rank === tag.rank} aria-label={`Tag ${tag.rank}, ${tag.hint}`}
          title={rank === tag.rank ? `${tag.hint} · tap to clear` : tag.hint}
          onClick={() => onTag(rank === tag.rank ? "N" : tag.rank)}>{tag.rank}</button>
      ))}
    </div>
  );
}
