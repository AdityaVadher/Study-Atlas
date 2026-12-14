"use client";

import { formatDistanceToNow } from "date-fns";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  cardRanks,
  reviewRatings,
  type CardRank,
  type FlashcardsPageData,
  type StudyCardRecord,
} from "@/lib/types";

/** Swiping after the answer is shown: left = Again, right = Good. */
const swipeRatings = { left: 1, right: 3 } as const;
const SWIPE_THRESHOLD = 90;
const MANAGE_PAGE_SIZE = 120;

const ratingStyles: Record<number, string> = {
  1: "border-rose-400/40 text-rose-600 dark:text-rose-300",
  2: "border-amber-400/40 text-amber-700 dark:text-amber-200",
  3: "border-[color:var(--accent)] bg-[color:var(--accent)] text-white",
  4: "border-emerald-400/40 text-emerald-700 dark:text-sky-200 dark:border-sky-300/40",
};

function originLabel(card: StudyCardRecord) {
  return card.isOfficial ? "Official" : card.origin === "ai" ? "AI" : "Yours";
}

function deckKey(card: StudyCardRecord) {
  return card.chapterId ? `ch:${card.chapterId}` : card.materialId ? `m:${card.materialId}` : "personal";
}

function sourceLine(card: StudyCardRecord) {
  const page = card.sourcePage ? `p. ${card.sourcePage}` : "";
  return [card.sourceExcerpt, page].filter(Boolean).join(" · ");
}

/** Milliseconds since `start`; only called from event handlers. */
function elapsedSince(start: number) {
  return start > 0 ? Date.now() - start : undefined;
}

function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

const rankMeta: Record<CardRank, { label: string; hint: string; glass: string; board: string }> = {
  N: {
    label: "Neutral",
    hint: "Unmarked",
    glass:
      "border-white/35 bg-[linear-gradient(135deg,rgba(255,255,255,0.64),rgba(226,232,240,0.20),rgba(255,255,255,0.20))] shadow-[0_35px_110px_rgba(100,116,139,0.16)] backdrop-blur-2xl dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.16),rgba(226,232,240,0.10),rgba(255,255,255,0.06))]",
    board: "border-slate-400/20 bg-slate-500/5",
  },
  S: {
    label: "S",
    hint: "Super Card",
    glass:
      "border-white/45 bg-[linear-gradient(135deg,rgba(255,255,255,0.72),rgba(255,213,128,0.32),rgba(255,255,255,0.22))] shadow-[0_35px_110px_rgba(245,158,11,0.28)] backdrop-blur-2xl dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.22),rgba(245,158,11,0.20),rgba(255,255,255,0.08))]",
    board: "border-amber-400/35 bg-amber-500/10",
  },
  A: {
    label: "A",
    hint: "High Priority",
    glass:
      "border-white/40 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),rgba(0,131,224,0.22),rgba(255,255,255,0.22))] shadow-[0_35px_110px_rgba(0,131,224,0.22)] backdrop-blur-2xl dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.20),rgba(0,131,224,0.20),rgba(255,255,255,0.08))]",
    board: "border-sky-400/35 bg-sky-500/10",
  },
  B: {
    label: "B",
    hint: "Important",
    glass:
      "border-white/35 bg-[linear-gradient(135deg,rgba(255,255,255,0.66),rgba(45,212,191,0.20),rgba(255,255,255,0.22))] shadow-[0_35px_110px_rgba(20,184,166,0.18)] backdrop-blur-2xl dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.18),rgba(20,184,166,0.16),rgba(255,255,255,0.08))]",
    board: "border-teal-400/30 bg-teal-500/10 dark:bg-white/5 dark:border-white/20",
  },
  C: {
    label: "C",
    hint: "Supporting",
    glass:
      "border-white/35 bg-[linear-gradient(135deg,rgba(255,255,255,0.62),rgba(148,163,184,0.20),rgba(255,255,255,0.20))] shadow-[0_35px_110px_rgba(100,116,139,0.18)] backdrop-blur-2xl dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.16),rgba(148,163,184,0.12),rgba(255,255,255,0.08))]",
    board: "border-slate-400/25 bg-slate-500/10",
  },
};

export function FlashcardsStudio({ data,links }: { data: FlashcardsPageData;links:Record<string,{href:string;label:string}[]> }) {
  function references(id:string){
    return links[id]?.map(ref=><a key={ref.href} className="tool mt-2" href={ref.href} target="_blank" rel="noopener">Open paper · {ref.label} ↗</a>);
  }
  const router = useRouter();
  const importRef = useRef<HTMLFormElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressOpenedEditor = useRef(false);
  const [mode, setMode] = useState<"manage" | "study">("manage");
  const [rankFilter, setRankFilter] = useState<CardRank | "all">("all");
  const [studySubject, setStudySubject] = useState("all");
  const [studyDeck, setStudyDeck] = useState("all");
  const [practice, setPractice] = useState(false);
  const [manageLimit, setManageLimit] = useState(MANAGE_PAGE_SIZE);
  const [editing, setEditing] = useState<StudyCardRecord | null>(null);
  const [previewCard, setPreviewCard] = useState<StudyCardRecord | null>(null);
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [reviewedThisSessionIds, setReviewedThisSessionIds] = useState<Set<string>>(() => new Set());
  const [cardUpdates, setCardUpdates] = useState<Map<string, StudyCardRecord>>(() => new Map());
  const [isPending, startTransition] = useTransition();
  const dragStartX = useRef<number | null>(null);
  const suppressNextClick = useRef(false);
  const cardShownAt = useRef<number>(0);
  const materialsById = useMemo(
    () => new Map(data.materials.map((material) => [material.id, material])),
    [data.materials],
  );
  const localAllCards = useMemo(
    () => data.allCards.map((card) => cardUpdates.get(card.id) ?? card),
    [cardUpdates, data.allCards],
  );
  const localDueCards = useMemo(
    () => data.dueCards.map((card) => cardUpdates.get(card.id) ?? card),
    [cardUpdates, data.dueCards],
  );
  const cardSubject = (card: StudyCardRecord) =>
    card.subjectName ?? (card.materialId ? materialsById.get(card.materialId)?.subject?.trim() : null) ?? "Personal";
  const subjects = Array.from(new Set(localAllCards.map(cardSubject))).sort((left, right) => left.localeCompare(right));
  const deckOptions = Array.from(
    new Map(
      localAllCards
        .filter((card) => studySubject === "all" || cardSubject(card) === studySubject)
        .map((card) => [deckKey(card), card.deckTitle] as const),
    ),
  );
  const filterStudyCards = (cards: StudyCardRecord[], excludeReviewed = false) =>
    cards.filter((card) => {
      if (excludeReviewed && reviewedThisSessionIds.has(card.id)) {
        return false;
      }
      const subjectMatches = studySubject === "all" || cardSubject(card) === studySubject;
      const deckMatches = studyDeck === "all" || deckKey(card) === studyDeck;
      return subjectMatches && deckMatches;
    });
  const filteredDueCards = filterStudyCards(localDueCards, true);
  const filteredAllCards = filterStudyCards(localAllCards, true);
  const reviewedFromQueue = localDueCards.filter((card) => reviewedThisSessionIds.has(card.id)).length;
  const optimisticDueCount = Math.max(data.counts.dueReviews + data.counts.newAvailable - reviewedFromQueue, 0);
  const optimisticStreak = reviewedThisSessionIds.size > 0 ? Math.max(data.calendar.currentStreak, 1) : data.calendar.currentStreak;
  // Practice mode lets a student keep going after the queue is empty without touching the schedule.
  const activeDeck = practice ? filteredAllCards : filteredDueCards;
  const topCard = activeDeck[0] ?? null;
  const nextCards = activeDeck.slice(1, 4);
  const filteredCards = useMemo(
    () =>
      rankFilter === "all"
        ? localAllCards
        : localAllCards.filter((card) => card.rank === rankFilter),
    [localAllCards, rankFilter],
  );
  const visibleCards = filteredCards.slice(0, manageLimit);
  const rankCounts = useMemo(
    () =>
      cardRanks.reduce<Record<CardRank, number>>(
        (counts, rank) => ({
          ...counts,
          [rank]: localAllCards.filter((card) => card.rank === rank).length,
        }),
        { N: 0, S: 0, A: 0, B: 0, C: 0 },
      ),
    [localAllCards],
  );
  const stats = useMemo(
    () => [
      ["To study today", optimisticDueCount],
      ["Library", localAllCards.length],
      ["Streak", optimisticStreak],
    ],
    [localAllCards.length, optimisticDueCount, optimisticStreak],
  );

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
      }
    };
  }, []);

  const topCardId = topCard?.id ?? null;
  useEffect(() => {
    cardShownAt.current = Date.now();
  }, [topCardId]);


  function beginCardPress(card: StudyCardRecord) {
    longPressOpenedEditor.current = false;
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
    }

    if (card.isOfficial) {
      return;
    }

    longPressTimer.current = setTimeout(() => {
      longPressOpenedEditor.current = true;
      setPreviewCard(null);
      setIsToolsOpen(true);
      setEditing(card);
      setMode("manage");
    }, 600);
  }

  function endCardPress(card: StudyCardRecord) {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }

    if (!longPressOpenedEditor.current) {
      setIsPreviewEditing(false);
      setPreviewCard(card);
    }
  }

  function cancelCardPress() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  function submitCard(form: HTMLFormElement) {
    const formData = new FormData(form);
    const payload = {
      materialId: formData.get("materialId") || undefined,
      topic: formData.get("topic"),
      prompt: formData.get("prompt"),
      answer: formData.get("answer"),
      sourceExcerpt: formData.get("sourceExcerpt"),
      rank: formData.get("rank"),
    };

    setError(null);
    startTransition(() => {
      void fetch(editing ? `/api/cards/${editing.id}` : "/api/cards", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(body?.error ?? "Flashcard save failed.");
          }
          setEditing(null);
          if (editing) {
            const material = payload.materialId ? materialsById.get(String(payload.materialId)) : undefined;
            const updatedCard: StudyCardRecord = {
              ...editing,
              materialId: material?.id ?? null,
              deckTitle: material?.title ?? "Personal flashcards",
              topic: String(payload.topic ?? editing.topic),
              prompt: String(payload.prompt ?? editing.prompt),
              answer: String(payload.answer ?? editing.answer),
              sourceExcerpt: String(payload.sourceExcerpt ?? editing.sourceExcerpt),
              rank: (payload.rank as CardRank | null) ?? editing.rank,
            };
            setCardUpdates((current) => new Map(current).set(updatedCard.id, updatedCard));
          }
          form.reset();
          router.refresh();
        })
        .catch((saveError: unknown) => {
          setError(saveError instanceof Error ? saveError.message : "Flashcard save failed.");
        });
    });
  }

  function deleteCard(cardId: string) {
    if (!window.confirm("Delete this flashcard?")) {
      return;
    }

    setError(null);
    startTransition(() => {
      void fetch(`/api/cards/${cardId}`, { method: "DELETE" })
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(body?.error ?? "Flashcard delete failed.");
          }
          router.refresh();
        })
        .catch((deleteError: unknown) => {
          setError(deleteError instanceof Error ? deleteError.message : "Flashcard delete failed.");
        });
    });
  }

  function clearLibrary() {
    if (!window.confirm("Delete every flashcard you created? Official decks and your progress on them stay.")) {
      return;
    }

    setError(null);
    startTransition(() => {
      void fetch("/api/cards", { method: "DELETE" })
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(body?.error ?? "Flashcard library clear failed.");
          }
          router.refresh();
        })
        .catch((clearError: unknown) => {
          setError(
            clearError instanceof Error ? clearError.message : "Flashcard library clear failed.",
          );
        });
    });
  }

  function moveCardRank(cardId: string, rank: CardRank) {
    setError(null);
    const currentCard = localAllCards.find((card) => card.id === cardId);
    if (currentCard) {
      const updatedCard = { ...currentCard, rank };
      setCardUpdates((current) => new Map(current).set(cardId, updatedCard));
      setPreviewCard((currentPreview) => currentPreview?.id === cardId ? updatedCard : currentPreview);
    }
    startTransition(() => {
      void fetch(`/api/cards/${cardId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rank }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(body?.error ?? "Card category update failed.");
          }
          router.refresh();
        })
        .catch((rankError: unknown) => {
          if (currentCard) {
            setCardUpdates((current) => new Map(current).set(cardId, currentCard));
            setPreviewCard((currentPreview) => currentPreview?.id === cardId ? currentCard : currentPreview);
          }
          setError(rankError instanceof Error ? rankError.message : "Card category update failed.");
        });
    });
  }

  function savePreviewCard(form: HTMLFormElement) {
    if (!previewCard) return;

    const formData = new FormData(form);
    const updatedCard: StudyCardRecord = {
      ...previewCard,
      prompt: String(formData.get("prompt") ?? previewCard.prompt),
      answer: String(formData.get("answer") ?? previewCard.answer),
    };

    setError(null);
    setCardUpdates((current) => new Map(current).set(updatedCard.id, updatedCard));
    setPreviewCard(updatedCard);
    startTransition(() => {
      void fetch(`/api/cards/${updatedCard.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialId: updatedCard.materialId,
          topic: updatedCard.topic,
          prompt: updatedCard.prompt,
          answer: updatedCard.answer,
          sourceExcerpt: updatedCard.sourceExcerpt,
          rank: updatedCard.rank,
        }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(body?.error ?? "Flashcard save failed.");
          }
          setIsPreviewEditing(false);
          router.refresh();
        })
        .catch((saveError: unknown) => {
          setCardUpdates((current) => new Map(current).set(previewCard.id, previewCard));
          setPreviewCard(previewCard);
          setError(saveError instanceof Error ? saveError.message : "Flashcard save failed.");
        });
    });
  }

  function review(card: StudyCardRecord, rating: number) {
    setError(null);
    setRevealed(false);
    setDragX(0);
    setReviewedThisSessionIds((current) => new Set(current).add(card.id));

    if (practice) {
      // Practice doesn't change the schedule; the card just moves to the back of this session.
      return;
    }

    setActiveCardId(card.id);
    const durationMs = elapsedSince(cardShownAt.current);
    startTransition(() => {
      void fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: card.id, rating, durationMs }),
      })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as { card?: StudyCardRecord; error?: string } | null;
          if (!response.ok) {
            throw new Error(body?.error ?? "Review failed.");
          }
          const reviewedCard = body?.card;
          if (reviewedCard) {
            setCardUpdates((current) => new Map(current).set(reviewedCard.id, reviewedCard));
          }
          setTimeout(() => router.refresh(), 0);
        })
        .catch((reviewError: unknown) => {
          setReviewedThisSessionIds((current) => {
            const next = new Set(current);
            next.delete(card.id);
            return next;
          });
          setError(reviewError instanceof Error ? reviewError.message : "Review failed.");
        })
        .finally(() => setActiveCardId(null));
    });
  }

  useEffect(() => {
    if (mode !== "study" || previewCard || !topCard) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (!topCard || event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey || document.querySelector("dialog[open]") || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) {
        return;
      }

      if (!revealed && (event.key === " " || event.key === "Enter")) {
        if(event.target instanceof Element && event.target.closest("a,summary,button")) return;
        event.preventDefault();
        setRevealed(true);
        return;
      }

      const rating = reviewRatings.find((option) => option.key === event.key);
      if (revealed && rating) {
        event.preventDefault();
        review(topCard, rating.value);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-[1.2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-2 sm:p-4">
              <p className="text-[10px] sm:text-xs font-semibold uppercase sm:tracking-[0.22em] text-[color:var(--muted)]">{label}</p>
              <p className="mt-2 text-3xl font-semibold">{value}</p>
            </div>
          ))}
        </div>
        <div className="flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-1">
          {(["manage", "study"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={(event) => {setMode(option); if(option==="study") event.currentTarget.blur()}}
              className={`rounded-full px-5 py-2 text-sm font-semibold capitalize transition ${
                mode === option ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--muted)]"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {mode === "manage" ? (
        <section className="grid gap-6">
          <div className="overflow-hidden rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] shadow-[0_24px_70px_var(--shadow-color)]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[color:var(--border-soft)] bg-[radial-gradient(circle_at_top_left,var(--accent-soft),transparent_42%),var(--panel-strong)] p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-[color:var(--muted)]">
                  Flashcard library
                </p>
                <h3 className="mt-2 text-3xl font-semibold">Manage Cards</h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--foreground-soft)]">
                  Click to preview. Long press one of your own cards to edit it. Official cards can be tagged but not edited.
                </p>
              </div>
              <button
                type="button"
                onClick={clearLibrary}
                className="rounded-full border border-rose-400/30 px-4 py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/10"
              >
                Delete my cards
              </button>
            </div>
            <div className="flex flex-wrap gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => setRankFilter("all")}
                className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                  rankFilter === "all"
                    ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-white"
                    : "border-[color:var(--border-soft)]"
                }`}
              >
                All · {localAllCards.length}
              </button>
              {cardRanks.map((rank) => (
                <button
                  key={rank}
                  type="button"
                  onClick={() => setRankFilter(rank)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                    rankFilter === rank
                      ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-white"
                      : "border-[color:var(--border-soft)]"
                  }`}
                >
                  {rankMeta[rank].label} · {rankCounts[rank]}
                </button>
              ))}
            </div>
            <div className="max-h-[calc(100vh-260px)] min-h-[460px] overflow-auto px-5 pb-5">
              {localAllCards.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                  No flashcards yet. Official decks appear here once they are published, and you can create or import your own below.
                </p>
              ) : null}
              {localAllCards.length > 0 && filteredCards.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                  No cards in this filter yet.
                </p>
              ) : null}
              <div className="grid auto-rows-fr grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3">
                {visibleCards.map((card) => (
                  <article
                        key={card.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={() => beginCardPress(card)}
                        onPointerUp={() => endCardPress(card)}
                        onPointerCancel={cancelCardPress}
                        onPointerLeave={cancelCardPress}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setPreviewCard(card);
                          }
                        }}
                        className={`flex min-h-[260px] cursor-pointer flex-col rounded-xl border p-4 shadow-[0_16px_45px_var(--shadow-color)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-[color:var(--accent)] ${rankMeta[card.rank].board}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap gap-2">
                              <span className="rounded-full bg-[color:var(--accent)] px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em] text-white">
                                {originLabel(card)}
                              </span>
                              <span className="rounded-full border border-[color:var(--border-soft)] px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em]">
                                {rankMeta[card.rank].label}
                              </span>
                            </div>
                            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--muted)]">{card.topic || card.deckTitle}</p>
                            <h5 className="mt-2 font-semibold">{card.prompt}</h5>
                          </div>
                          <span className="text-xs text-[color:var(--muted)]">
                            {card.state === 0 ? "new" : `due ${formatDistanceToNow(new Date(card.dueAt), { addSuffix: true })}`}
                          </span>
                        </div>
                        <p className="mt-3 line-clamp-4 text-sm leading-6 text-[color:var(--foreground-soft)]">{card.answer}</p>
                        <div className="mt-auto flex flex-wrap gap-2 pt-4">
                          {cardRanks.map((targetRank) => (
                            <button
                              key={targetRank}
                              type="button"
                              disabled={card.rank === targetRank || isPending}
                              onPointerDown={(event) => event.stopPropagation()}
                              onClick={(event) => {
                                event.stopPropagation();
                                moveCardRank(card.id, targetRank);
                              }}
                              className="min-w-11 rounded-full border border-[color:var(--border-soft)] px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                            >
                              {targetRank === "N" ? "Neutral" : targetRank}
                            </button>
                          ))}
                          {card.isOfficial ? null : (
                            <>
                              <button
                                type="button"
                                onPointerDown={(event) => event.stopPropagation()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setIsToolsOpen(true);
                                  setEditing(card);
                                }}
                                className="rounded-full border border-[color:var(--border-soft)] px-4 py-2 text-xs font-semibold"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onPointerDown={(event) => event.stopPropagation()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  deleteCard(card.id);
                                }}
                                className="rounded-full border border-rose-400/30 px-4 py-2 text-xs font-semibold text-rose-500"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                  </article>
                ))}
              </div>
              {filteredCards.length > visibleCards.length ? (
                <div className="mt-4 flex items-center justify-center gap-3">
                  <span className="text-xs text-[color:var(--muted)]">
                    Showing {visibleCards.length} of {filteredCards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setManageLimit((limit) => limit + MANAGE_PAGE_SIZE)}
                    className="rounded-full border border-[color:var(--border-soft)] px-4 py-2 text-xs font-semibold"
                  >
                    Show more
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <section className="no-panel-motion overflow-hidden rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] shadow-[0_16px_45px_var(--shadow-color)]">
            <button
              type="button"
              onClick={() => setIsToolsOpen((open) => !open)}
              className="no-control-motion flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              aria-expanded={isToolsOpen}
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-[color:var(--muted)]">
                  Card tools
                </p>
                <h3 className="mt-1 text-xl font-semibold">
                  {editing ? "Editing a card" : "Create or import your own cards"}
                </h3>
              </div>
              <span className="rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-xs font-semibold text-[color:var(--foreground-soft)]">
                {isToolsOpen ? "Hide tools" : "Open tools"}
              </span>
            </button>
            {isToolsOpen ? (
            <div className="grid min-w-0 grid-cols-1 gap-4 border-t border-[color:var(--border-soft)] p-5 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
              <form
                key={editing?.id ?? "new-card"}
                className="min-w-0 rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitCard(event.currentTarget);
                }}
              >
                <h3 className="text-xl font-semibold">{editing ? "Edit Flashcard" : "Create Flashcard"}</h3>
                <div className="mt-4 grid gap-3">
                  <select
                    name="materialId"
                    defaultValue={editing?.materialId ?? ""}
                    className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base"
                  >
                    <option value="">Personal Flashcards</option>
                    {data.materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.title}
                      </option>
                    ))}
                  </select>
                  <select
                    name="rank"
                    defaultValue={editing?.rank ?? "N"}
                    className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base"
                  >
                    {cardRanks.map((rank) => (
                      <option key={rank} value={rank}>
                        {rankMeta[rank].label} - {rankMeta[rank].hint}
                      </option>
                    ))}
                  </select>
                  <input name="topic" required defaultValue={editing?.topic ?? ""} placeholder="Topic" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base" />
                  <textarea name="prompt" required rows={3} defaultValue={editing?.prompt ?? ""} placeholder="Exam-style question" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base" />
                  <textarea name="answer" required rows={5} defaultValue={editing?.answer ?? ""} placeholder="Detailed answer for revision" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base leading-6" />
                  <textarea name="sourceExcerpt" required rows={2} defaultValue={editing?.sourceExcerpt ?? ""} placeholder="Textbook source line or reference" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base" />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="submit" disabled={isPending} className="rounded-full bg-[color:var(--accent)] px-5 py-3 text-sm font-semibold text-white">
                    {isPending ? "Saving..." : editing ? "Save Changes" : "Create Card"}
                  </button>
                  {editing ? (
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>

              <div className="grid min-w-0 content-start gap-4">
              <form
                ref={importRef}
                className="min-w-0 rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  const formData = new FormData(event.currentTarget);
                  setError(null);
                  startTransition(() => {
                    void fetch("/api/cards/import", { method: "POST", body: formData })
                      .then(async (response) => {
                        if (!response.ok) {
                          const body = (await response.json().catch(() => null)) as { error?: string } | null;
                          throw new Error(body?.error ?? "Spreadsheet import failed.");
                        }
                        importRef.current?.reset();
                        router.refresh();
                      })
                      .catch((importError: unknown) => {
                        setError(importError instanceof Error ? importError.message : "Spreadsheet import failed.");
                      });
                  });
                }}
              >
                <h3 className="text-xl font-semibold">Bulk Import</h3>
                <div className="mt-4 grid gap-3">
                  <select name="materialId" defaultValue="" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base">
                    <option value="">Personal Flashcards</option>
                    {data.materials.map((material) => (
                      <option key={material.id} value={material.id}>{material.title}</option>
                    ))}
                  </select>
                  <input name="file" required type="file" accept=".xlsx,.xls,.csv" className="w-full min-w-0 rounded-xl border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel-strong)] px-4 py-3 text-base file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white" />
                </div>
                <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">Use columns: topic, question, answer, source.</p>
                <button type="submit" disabled={isPending} className="mt-4 rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold">
                  Import Excel / CSV
                </button>
              </form>

              </div>
            </div>
            ) : null}
          </section>
        </section>
      ) : (
        <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
          <div className="mx-auto max-w-2xl">
            <h3 className="text-center text-2xl font-semibold">{practice ? "Practice" : "Today's Stack"}</h3>
            <p className="mt-2 text-center text-sm text-[color:var(--muted)]">
              Try to recall the answer, then reveal it and rate yourself honestly.
              <span className="hidden sm:inline"> Keys: Space to reveal, 1–4 to rate.</span>
            </p>
            <div className="mt-6 grid min-w-0 gap-3 rounded-[1.25rem] border border-[color:var(--border-soft)] bg-white/20 p-4 backdrop-blur-xl dark:bg-white/10 sm:grid-cols-2">
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                Subject
                <select
                  value={studySubject}
                  onChange={(event) => {
                    setStudySubject(event.target.value);
                    setStudyDeck("all");
                    setRevealed(false);
                    setDragX(0);
                  }}
                  className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-base normal-case tracking-normal text-[color:var(--foreground)] transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]"
                >
                  <option value="all">All subjects</option>
                  {subjects.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                Chapter / deck
                <select
                  value={studyDeck}
                  onChange={(event) => {
                    setStudyDeck(event.target.value);
                    setRevealed(false);
                    setDragX(0);
                  }}
                  className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-base normal-case tracking-normal text-[color:var(--foreground)] transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]"
                >
                  <option value="all">All decks</option>
                  {deckOptions.map(([key, title]) => (
                    <option key={key} value={key}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs leading-5 text-[color:var(--muted)] sm:col-span-2">
                {practice
                  ? `Practice mode · ${activeDeck.length} card${activeDeck.length === 1 ? "" : "s"} · ratings here don't change your schedule.`
                  : `${activeDeck.length} card${activeDeck.length === 1 ? "" : "s"} left today · up to ${data.counts.newPerDay} new cards a day.`}
              </p>
            </div>
            <div className="relative mt-8 h-[520px]">
              {nextCards.map((card, index) => (
                <div
                  key={card.id}
                  className="absolute inset-x-4 top-8 rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-6 shadow-[0_20px_60px_var(--shadow-color)]"
                  style={{ transform: `translateY(${(index + 1) * 18}px) scale(${1 - (index + 1) * 0.04})`, opacity: 0.7 - index * 0.18 }}
                />
              ))}
              {topCard ? (
                <button
                  type="button"
                  disabled={isPending && activeCardId === topCard.id}
                  aria-label={revealed ? "Answer shown" : "Show answer"}
                  onClick={() => {
                    if (suppressNextClick.current) {
                      suppressNextClick.current = false;
                      return;
                    }
                    setRevealed(true);
                  }}
                  onPointerDown={(event) => {
                    dragStartX.current = event.clientX;
                    suppressNextClick.current = false;
                    setDragX(0);
                    if (revealed) {
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }
                  }}
                  onPointerMove={(event) => {
                    if (!revealed || dragStartX.current === null || event.buttons !== 1) {
                      return;
                    }
                    const offset = event.clientX - dragStartX.current;
                    if (Math.abs(offset) > 6) {
                      suppressNextClick.current = true;
                    }
                    setDragX(Math.max(-170, Math.min(170, offset)));
                  }}
                  onPointerUp={() => {
                    dragStartX.current = null;
                    if (revealed && dragX <= -SWIPE_THRESHOLD) review(topCard, swipeRatings.left);
                    else if (revealed && dragX >= SWIPE_THRESHOLD) review(topCard, swipeRatings.right);
                    setDragX(0);
                  }}
                  onPointerCancel={() => {
                    dragStartX.current = null;
                    setDragX(0);
                  }}
                  className={`absolute inset-0 w-full touch-pan-y overflow-y-auto rounded-[1.5rem] border p-7 text-left transition ${rankMeta[topCard.rank].glass}`}
                  style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)` }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-[color:var(--accent)] px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em] text-white">
                          {originLabel(topCard)}
                        </span>
                        {topCard.state === 0 ? (
                          <span className="rounded-full border border-white/45 bg-white/25 px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em] backdrop-blur-xl">
                            New
                          </span>
                        ) : null}
                        {topCard.rank !== "N" ? (
                          <span className="rounded-full border border-white/45 bg-white/25 px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em] backdrop-blur-xl">
                            {topCard.rank} · {rankMeta[topCard.rank].hint}
                          </span>
                        ) : null}
                      </div>
                      {topCard.topic ? (
                        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.26em] text-[color:var(--muted)]">{topCard.topic}</p>
                      ) : null}
                      <h4 className="mt-4 text-2xl font-semibold leading-tight">{topCard.prompt}</h4>
                    </div>
                    <span className="rounded-full border border-[color:var(--border-soft)] px-3 py-1 text-xs text-[color:var(--muted)]">{topCard.deckTitle}</span>
                  </div>
                  <div className="mt-8 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-5">
                    {revealed ? (
                      <div className="grid gap-4">
                        <p className="whitespace-pre-line text-sm leading-7 text-[color:var(--foreground-soft)]">{topCard.answer}</p>
                        {topCard.explanation ? (
                          <p className="whitespace-pre-line border-t border-[color:var(--border-soft)] pt-4 text-sm leading-7 text-[color:var(--muted)]">
                            {topCard.explanation}
                          </p>
                        ) : null}
                        {sourceLine(topCard) ? (
                          <p className="text-xs leading-5 text-[color:var(--muted)]">Source: {sourceLine(topCard)}</p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-sm text-[color:var(--muted)]">Recall the answer, then tap to check it.</p>
                    )}
                  </div>
                </button>
              ) : (
                <div className="absolute inset-0 grid place-items-center rounded-[1.5rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-6 text-center text-[color:var(--muted)]">
                  <div className="grid justify-items-center gap-4">
                    <p className="text-lg font-semibold text-[color:var(--foreground)]">
                      {practice ? "Nothing left to practise here." : localAllCards.length === 0 ? "No cards yet." : "All caught up for today."}
                    </p>
                    {!practice && localAllCards.length > 0 ? (
                      <>
                        <p className="max-w-sm text-sm">Come back tomorrow for your next reviews, or practise now without changing your schedule.</p>
                        <button
                          type="button"
                          onClick={() => {
                            setPractice(true);
                            setReviewedThisSessionIds(new Set());
                            setRevealed(false);
                          }}
                          className="rounded-full border border-[color:var(--border-soft)] px-5 py-2.5 text-sm font-semibold text-[color:var(--foreground)]"
                        >
                          Practise anyway
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
            {revealed && topCard && references(topCard.id)}
            {practice ? (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setPractice(false);
                    setReviewedThisSessionIds(new Set());
                    setRevealed(false);
                  }}
                  className="text-xs font-semibold text-[color:var(--muted)] underline underline-offset-4"
                >
                  Back to today&apos;s stack
                </button>
              </div>
            ) : null}
            {topCard ? (
              <div className="mt-6 grid gap-3">
                {revealed ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {reviewRatings.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        disabled={isPending && activeCardId === topCard.id}
                        onClick={() => review(topCard, option.value)}
                        className={`rounded-full border px-4 py-3 text-sm font-semibold ${ratingStyles[option.value]}`}
                      >
                        {option.label}
                        <span className="ml-2 hidden text-xs opacity-60 sm:inline">{option.key}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealed(true)}
                    className="rounded-full bg-[color:var(--accent)] px-6 py-3 text-sm font-semibold text-white"
                  >
                    Show answer
                    <span className="ml-2 hidden text-xs opacity-70 sm:inline">Space</span>
                  </button>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[color:var(--muted)]">
                  {revealed ? <span>Swipe left for Again, right for Good.</span> : null}
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewEditing(false);
                      setPreviewCard(topCard);
                    }}
                    className="font-semibold underline underline-offset-4"
                  >
                    {topCard.isOfficial ? "Tag this card" : "Tag or edit this card"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      )}

      {error ? (
        <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
          {error}
        </p>
      ) : null}

      {previewCard ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-white/42 p-4 backdrop-blur-[2px] dark:bg-black/65"
          onClick={() => {
            setPreviewCard(null);
            setIsPreviewEditing(false);
          }}
        >
          <article
            className="max-h-[86vh] w-full max-w-4xl overflow-auto rounded-[1.5rem] border border-white/80 bg-white p-6 text-black shadow-[0_30px_100px_rgba(31,50,48,0.22)] ring-1 ring-black/5 dark:border-white/15 atlas-detail dark:shadow-[0_30px_100px_rgba(0,0,0,0.34)]"
            onClick={(event) => event.stopPropagation()}
          >
            <form
              key={`${previewCard.id}-${isPreviewEditing ? "edit" : "view"}`}
              onSubmit={(event) => {
                event.preventDefault();
                savePreviewCard(event.currentTarget);
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-3 flex flex-wrap gap-2">
                    <span className="rounded-full bg-black px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em] text-white">
                    {originLabel(previewCard)}
                    </span>
                    <span className="rounded-full border border-black/10 bg-white px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em]">
                    {previewCard.rank} · {rankMeta[previewCard.rank].hint}
                    </span>
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#687875] dark:text-[var(--muted)]">
                    {previewCard.topic}
                  </p>
                  {isPreviewEditing ? (
                    <textarea
                      name="prompt"
                      required
                      rows={3}
                      defaultValue={previewCard.prompt}
                      className="mt-3 w-full resize-y rounded-[1rem] border border-black/10 bg-[#f7fbfa] px-4 py-3 text-2xl font-semibold leading-tight text-black"
                    />
                  ) : (
                    <h3 className="mt-3 text-2xl font-semibold leading-tight">{previewCard.prompt}</h3>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewCard(null);
                    setIsPreviewEditing(false);
                  }}
                  className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-semibold"
                >
                  Close
                </button>
              </div>
              <div className="mt-6 rounded-xl border border-black/10 bg-[#f7fbfa] p-5">
                {isPreviewEditing ? (
                  <textarea
                    name="answer"
                    required
                    rows={7}
                    defaultValue={previewCard.answer}
                    className="w-full resize-y bg-transparent text-sm leading-7 text-[#4c5d5a] dark:text-[var(--foreground-soft)] outline-none"
                  />
                ) : (
                  <p className="whitespace-pre-line text-sm leading-7 text-[#4c5d5a] dark:text-[var(--foreground-soft)]">
                    {previewCard.answer}
                  </p>
                )}
              </div>
              {previewCard.explanation && !isPreviewEditing ? (
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#4c5d5a] dark:text-[var(--foreground-soft)]">{previewCard.explanation}</p>
              ) : null}
              {references(previewCard.id)}
              {sourceLine(previewCard) ? (
                <p className="mt-4 text-xs leading-5 text-[#687875] dark:text-[var(--muted)]">
                  Source: {sourceLine(previewCard)}
                </p>
              ) : null}
              {!isPreviewEditing ? (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-bold uppercase tracking-[0.18em] text-[#687875] dark:text-[var(--muted)]">Category</span>
                  {cardRanks.map((targetRank) => (
                    <button
                      key={targetRank}
                      type="button"
                      disabled={previewCard.rank === targetRank || isPending}
                      onClick={() => moveCardRank(previewCard.id, targetRank)}
                      className={`min-w-11 rounded-full border px-3 py-2 text-xs font-bold disabled:opacity-100 ${
                        previewCard.rank === targetRank
                          ? "border-black bg-black text-white"
                          : "border-black/10 text-[#4c5d5a] dark:text-[var(--foreground-soft)]"
                      }`}
                    >
                      {targetRank === "N" ? "Neutral" : targetRank}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-2">
                {isPreviewEditing ? (
                  <>
                    <button type="submit" disabled={isPending} className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white">
                      {isPending ? "Saving..." : "Save card"}
                    </button>
                    <button type="button" onClick={() => setIsPreviewEditing(false)} className="rounded-full border border-black/10 px-5 py-3 text-sm font-semibold">
                      Cancel
                    </button>
                  </>
                ) : previewCard.isOfficial ? null : (
                  <>
                  <button
                    type="button"
                    onClick={() => setIsPreviewEditing(true)}
                    className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white"
                  >
                    Edit This Card
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewCard.id;
                      setPreviewCard(null);
                      setIsPreviewEditing(false);
                      deleteCard(id);
                    }}
                    className="rounded-full border border-rose-400/30 px-5 py-3 text-sm font-semibold text-rose-500"
                  >
                    Delete
                  </button>
                  </>
                )}
              </div>
            </form>
          </article>
        </div>
      ) : null}
    </div>
  );
}
