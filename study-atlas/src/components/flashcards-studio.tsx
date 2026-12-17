"use client";

import "./folio-session.css";
import "./review-paper.css";
import { ReviewSubjects } from "./review-subjects";
import { allStudySubjects, studySubjectKey, studySubjectOptions } from "@/lib/study-subjects";
import { ArrowLeft, ChevronDown, Library, Maximize2, Tags, X } from "lucide-react";
import { CardFocus, StarButton, useStarredCards } from "./card-focus";

import { formatDistanceToNow } from "date-fns";
import { createEmptyCard, fsrs, State, type Card as FsrsCard, type Grade } from "ts-fsrs";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  cardRanks,
  reviewRatings,
  type CardRank,
  type FlashcardsPageData,
  type StudyCardRecord,
} from "@/lib/types";

/** Unfuzzed preview of the next interval, shown under each grade like Anki.
 *  Only New and Review cards: their schedule needs no learning-step state. */
const previewScheduler = fsrs({ enable_fuzz: false });
function nextIntervalLabel(card: StudyCardRecord, rating: number, now: Date) {
  if (card.state !== State.New && card.state !== State.Review) return null;
  const base: FsrsCard = card.state === State.New ? createEmptyCard(now) : {
    ...createEmptyCard(now),
    due: new Date(card.dueAt),
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    state: State.Review,
    last_review: card.lastReviewedAt ? new Date(card.lastReviewedAt) : undefined,
  };
  const minutes = (previewScheduler.next(base, now, rating as Grade).card.due.getTime() - now.getTime()) / 60000;
  if (minutes < 60) return Math.max(1, Math.round(minutes)) + "m";
  if (minutes < 1440) return Math.round(minutes / 60) + "h";
  const days = minutes / 1440;
  if (days < 30) return Math.round(days) + "d";
  if (days < 365) return Math.round(days / 30) + "mo";
  return (days / 365).toFixed(1).replace(/\.0$/, "") + "y";
}

/** Swiping after the answer is shown: left = Again, right = Good. */
const swipeRatings = { left: 1, right: 3 } as const;
const SWIPE_THRESHOLD = 90;
const MANAGE_PAGE_SIZE = 120;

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

const rankMeta: Record<CardRank, { label: string; hint: string }> = {
  N: {
    label: "Neutral",
    hint: "Unmarked",
  },
  S: {
    label: "S",
    hint: "Super Card",
  },
  A: {
    label: "A",
    hint: "High Priority",
  },
  B: {
    label: "B",
    hint: "Important",
  },
  C: {
    label: "C",
    hint: "Supporting",
  },
};

export function FlashcardsStudio({ data, links, configuredSubjects, owner = "local" }: {
  data: FlashcardsPageData;
  /** Signed-in owner id; keys the stars kept in this browser. */
  owner?: string;
  links: Record<string, { href: string; label: string }[]>;
  configuredSubjects?: string[];
}) {
  function references(id:string){
    return links[id]?.map(ref=><a key={ref.href} className="tool mt-2" href={ref.href} target="_blank" rel="noopener">Open paper · {ref.label} ↗</a>);
  }
  const router = useRouter();
  const importRef = useRef<HTMLFormElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressOpenedEditor = useRef(false);
  const [mode, setMode] = useState<"manage" | "study">(data.allCards.length ? "study" : "manage");
  const [rankFilter, setRankFilter] = useState<CardRank | "all">("all");
  const [studySubject, setStudySubject] = useState(allStudySubjects);
  const [studyDeck, setStudyDeck] = useState("all");
  const [practice, setPractice] = useState(false);
  const [manageLimit, setManageLimit] = useState(MANAGE_PAGE_SIZE);
  const [editing, setEditing] = useState<StudyCardRecord | null>(null);
  const [previewCard, setPreviewCard] = useState<StudyCardRecord | null>(null);
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);
  // Answers are transient, never cached across accounts or written to the schedule.
  const [openAnswers, setOpenAnswers] = useState<Set<string>>(() => new Set());
  const decksBySubject = useRef(new Map<string, string>());
  const reviewSurface = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLSpanElement>(null);
  const options = useRef<HTMLDialogElement>(null);
  const [dragX, setDragX] = useState(0);
  const [focusCards, setFocusCards] = useState(false);
  const { starred, toggle: toggleStar } = useStarredCards(owner);
  const [error, setError] = useState<string | null>(null);
  const [isToolsOpen, setIsToolsOpen] = useState(data.allCards.length === 0);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [reviewedThisSessionIds, setReviewedThisSessionIds] = useState<Set<string>>(() => new Set());
  const [practisedIds, setPractisedIds] = useState<Set<string>>(() => new Set());
  const [cardUpdates, setCardUpdates] = useState<Map<string, StudyCardRecord>>(() => new Map());
  const [isPending, startTransition] = useTransition();
  const dragStartX = useRef<number | null>(null);
  const suppressNextClick = useRef(false);
  const restoreReviewFocus = useRef(false);
  const revealButton = useRef<HTMLButtonElement>(null);
  const firstRating = useRef<HTMLButtonElement>(null);
  const completionHeading = useRef<HTMLHeadingElement>(null);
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
    card.subjectName?.trim() || card.subjectCode?.trim() || (card.materialId && materialsById.get(card.materialId)?.subject?.trim()) || "Personal";
  const subjects = studySubjectOptions(configuredSubjects, localAllCards.map(cardSubject));
  const selectedPaper = subjects.find(option => option.key === studySubject);
  const cardsInScope = selectedPaper ? localAllCards.filter(card => studySubjectKey(cardSubject(card)) === studySubject).length : localAllCards.length;
  // Unassigned cards remain accessible via All or the deck filters, not a seventh exam shortcut.
  const dockSubjects = subjects.filter(option => option.key !== "custom:personal");
  const deckOptions = Array.from(
    new Map(
      localAllCards
        .filter((card) => studySubject === allStudySubjects || studySubjectKey(cardSubject(card)) === studySubject)
        .map((card) => [deckKey(card), card.deckTitle] as const),
    ),
  );
  const matchesFilters = (card: StudyCardRecord) =>
    (studySubject === allStudySubjects || studySubjectKey(cardSubject(card)) === studySubject) &&
    (studyDeck === "all" || deckKey(card) === studyDeck);
  const hasFilter = studySubject !== allStudySubjects || studyDeck !== "all";
  const remaining = localDueCards.filter(card => !reviewedThisSessionIds.has(card.id));
  const queue = practice ? localAllCards.filter(card => !practisedIds.has(card.id)) : remaining;
  // Today's server queue fills its new-card allowance from one paper first, so a
  // paper or deck filter tops up with that paper's own unseen cards.
  const queuedIds = new Set(queue.map(card => card.id));
  const reviewedNewInScope = localAllCards.filter(card => reviewedThisSessionIds.has(card.id) && matchesFilters(card) && !data.dueCards.some(due => due.id === card.id && due.state !== 0)).length;
  const scopedNew = hasFilter && !practice
    ? localAllCards
        .filter(card => card.state === 0 && !queuedIds.has(card.id) && !reviewedThisSessionIds.has(card.id) && matchesFilters(card))
        .slice(0, Math.max(0, data.counts.newPerDay - reviewedNewInScope - queue.filter(card => card.state === 0 && matchesFilters(card)).length))
    : [];
  const activeDeck = [...queue.filter(matchesFilters), ...scopedNew];
  // The server may return only the first 200 cards. Keep whole-library totals.
  const completed = data.dueCards.filter(card => reviewedThisSessionIds.has(card.id));
  const newDone = completed.filter(card => card.state === 0).length;
  const newCount = Math.max(0, data.counts.newAvailable - newDone);
  const dueCount = Math.max(0, data.counts.dueReviews - (completed.length - newDone));
  const filtersHideQueue = hasFilter && !activeDeck.length && queue.length > 0;
  function changeSubject(subject: string) {
    decksBySubject.current.set(studySubject, studyDeck);
    const remembered = decksBySubject.current.get(subject);
    const valid = remembered && localAllCards.some(card =>
      (subject === allStudySubjects || studySubjectKey(cardSubject(card)) === subject) && deckKey(card) === remembered);
    setStudyDeck(valid ? remembered : "all");
    setStudySubject(subject);
    setDragX(0);
    suppressNextClick.current = false;
  }
  function switchPaper(subject: string) {
    changeSubject(subject);
    // Keep both the new prompt and the subject rack on screen on short phones.
    reviewSurface.current?.scrollIntoView({ block: "nearest" });
  }
  function clearFilters() {
    changeSubject(allStudySubjects);
    setStudyDeck("all");
  }
  const topCard = activeDeck[0] ?? null;
  const currentSubject = topCard ? cardSubject(topCard) : studySubject;
  const revealed = !!topCard && openAnswers.has(topCard.id);
  function setRevealed(show: boolean) {
    if (!topCard) return;
    setOpenAnswers(current => {
      const next = new Set(current);
      if (show) next.add(topCard.id);
      else next.delete(topCard.id);
      return next;
    });
  }
  const done = practice ? practisedIds.size : reviewedThisSessionIds.size;
  const doneInQueue = practice
    ? localAllCards.filter(card => practisedIds.has(card.id) && matchesFilters(card)).length
    : localAllCards.filter(card => reviewedThisSessionIds.has(card.id) && matchesFilters(card)).length;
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
  const stats = selectedPaper ? [
    ["In this queue", activeDeck.length],
    ["Subject cards", cardsInScope],
  ] : [
    ["Due", dueCount],
    ["New today", newCount],
    ["Cards", localAllCards.length],
    ["Streak", reviewedThisSessionIds.size ? Math.max(data.calendar.currentStreak, 1) : data.calendar.currentStreak],
  ] as const;

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
      }
    };
  }, []);

  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editing && isToolsOpen) editor.current?.scrollIntoView({block:"nearest"});
  }, [editing, isToolsOpen]);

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

  useEffect(() => {
    // For a long question, bring the start of the answer into the paper's own
    // viewport without scrolling the controls or surrounding page away.
    const el = answer.current;
    const scroll = el?.closest(".recall-scroll");
    if (!el || !scroll) return;
    const top = el.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    if (top > scroll.clientHeight - 70) scroll.scrollTop += top - 16;
  }, [topCardId, revealed, mode]);

  function reveal() {
    restoreReviewFocus.current = true;
    setRevealed(true);
  }

  useEffect(() => {
    if (!restoreReviewFocus.current) return;
    restoreReviewFocus.current = false;
    if (!topCard) completionHeading.current?.focus();
    else if (revealed) firstRating.current?.focus();
    else revealButton.current?.focus();
  }, [topCard, revealed]);

  function review(card: StudyCardRecord, rating: number) {
    restoreReviewFocus.current = true;
    setError(null);
    setRevealed(false);
    setDragX(0);
    if (practice) {
      setPractisedIds(current => new Set(current).add(card.id));
      return;
    }
    setReviewedThisSessionIds(current => new Set(current).add(card.id));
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
      if (!topCard || event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey || document.querySelector("dialog[open]:not(.card-focus)") || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) {
        return;
      }

      if (!revealed && (event.key === " " || event.key === "Enter")) {
        if(event.target instanceof Element && event.target.closest("a,summary,button")) return;
        event.preventDefault();
        reveal();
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
    <div className="folio-flashcards grid min-w-0 gap-4">
      <h1 className="sr-only">Flashcards</h1>
      {mode === "manage" ? (
        <section className="grid min-w-0 gap-4">
          <button className="justify-self-start inline-flex items-center min-h-11 gap-2 text-sm font-semibold"
            onClick={() => setMode("study")}>
            <ArrowLeft aria-hidden size={17} /> Back to study
          </button>
          <section className="min-w-0 rounded-xl border border-[var(--border-soft)] bg-[var(--panel-strong)]">
            <button
              type="button"
              onClick={() => setIsToolsOpen((open) => !open)}
              className="no-control-motion flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              aria-expanded={isToolsOpen}
            >
              <span className="font-semibold">{editing ? "Edit card" : "Create or import cards"}</span>
              <span className="text-sm text-[var(--highlight)]">{isToolsOpen ? "Collapse" : "Expand"}</span>
            </button>
            {isToolsOpen ? (
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 border-t border-[color:var(--border-soft)] p-3 sm:p-4 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <form
                ref={editor}
                key={editing?.id ?? "new-card"}
                className="min-w-0"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitCard(event.currentTarget);
                }}
              >
                <h3 className="text-xl font-semibold">{editing ? "Edit Flashcard" : "New card"}</h3>
                <div className="mt-4 grid gap-3">
                  <details open={!!editing}>
                    <summary className="cursor-pointer py-3 text-sm font-medium">Deck and rank (optional)</summary>
                    <div className="grid gap-3 lg:grid-cols-2">
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Card deck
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
                  </label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Card rank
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
                  </label>
                  </div>
                  </details>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Topic
                    <input name="topic" required minLength={2} defaultValue={editing?.topic ?? ""} placeholder="Topic" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base" />
                  </label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Question
                    <textarea name="prompt" required minLength={8} rows={2} defaultValue={editing?.prompt ?? ""} placeholder="Question" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base" />
                  </label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Answer
                    <textarea name="answer" required minLength={2} rows={3} defaultValue={editing?.answer ?? ""} placeholder="Answer" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base leading-6" />
                  </label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Source
                    <textarea name="sourceExcerpt" required minLength={2} rows={1} defaultValue={editing?.sourceExcerpt ?? ""} placeholder="Reference or memory cue" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base" />
                  </label>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="submit" disabled={isPending} className="action">
                    {isPending ? "Saving..." : editing ? "Save changes" : "Create card"}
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

              <div className="grid min-w-0 content-start gap-4 border-[var(--border-soft)] max-md:border-t max-md:pt-4 md:border-l md:pl-5">
              <form
                ref={importRef}
                className="min-w-0"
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
                <h3 className="text-xl font-semibold">Import cards</h3>
                <div className="mt-4 grid gap-3">
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Import deck
                    <select name="materialId" defaultValue="" className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base">
                    <option value="">Personal Flashcards</option>
                    {data.materials.map((material) => (
                      <option key={material.id} value={material.id}>{material.title}</option>
                    ))}
                  </select>
                  </label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Spreadsheet
                    <input name="file" required type="file" accept=".xlsx,.xls,.csv" className="w-full min-w-0 rounded-xl border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel-strong)] px-4 py-3 text-base file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-[var(--background)]" />
                  </label>
                </div>
                <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">Columns in order — topic, question, answer, source.</p>
                <button type="submit" disabled={isPending} className="mt-4 rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold">
                  Import Excel / CSV
                </button>
              </form>

              </div>
            </div>
            ) : null}
          </section>
          {localAllCards.length > 0 && <div className="surface">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>Card library</h2>
              <details className="text-sm">
                <summary>Library actions</summary>
              <button
                type="button"
                onClick={clearLibrary}
                className="rounded-full border border-rose-400/30 px-4 py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/10"
              >
                Delete my cards
              </button>
              </details>
            </div>
            <div className="flex flex-wrap gap-2 py-3">
              <button
                type="button"
                aria-pressed={rankFilter === "all"} onClick={() => setRankFilter("all")}
                className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                  rankFilter === "all"
                    ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[var(--background)]"
                    : "border-[color:var(--border-soft)]"
                }`}
              >
                All · {localAllCards.length}
              </button>
              {cardRanks.map((rank) => (
                <button
                  key={rank}
                  type="button"
                  aria-pressed={rankFilter === rank} onClick={() => setRankFilter(rank)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                    rankFilter === rank
                      ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[var(--background)]"
                      : "border-[color:var(--border-soft)]"
                  }`}
                >
                  {rankMeta[rank].label} · {rankCounts[rank]}
                </button>
              ))}
            </div>
            <div className="max-h-[calc(100dvh-230px)] overflow-auto">
              {localAllCards.length > 0 && filteredCards.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                  No cards with this rank. <button type="button" className="tool ghost" onClick={() => setRankFilter("all")}>Clear filter</button>
                </p>
              ) : null}
              <div className="review-rows">
                {visibleCards.map(card => (
                  <article key={card.id}>
                    <button type="button" className="review-prompt"
                      onPointerDown={() => beginCardPress(card)}
                      onPointerCancel={cancelCardPress} onPointerLeave={cancelCardPress}
                      onPointerUp={cancelCardPress}
                      onClick={event => {
                        if (event.detail === 0) longPressOpenedEditor.current = false;
                        endCardPress(card);
                      }}>
                      <strong>{card.prompt}</strong>
                      <small>{card.topic || card.deckTitle} · {originLabel(card)} · {card.state === 0 ? "New" : formatDistanceToNow(new Date(card.dueAt), { addSuffix: true })}</small>
                    </button>
                    <select className="tool" aria-label={"Rank for " + card.prompt} value={card.rank} disabled={isPending}
                      onChange={event => moveCardRank(card.id, event.target.value as CardRank)}>
                      {cardRanks.map(rank => <option value={rank} key={rank}>{rankMeta[rank].label}</option>)}
                    </select>
                    {!card.isOfficial && <>
                      <button className="tool" onClick={() => { setIsToolsOpen(true); setEditing(card); }}>Edit</button>
                      <details>
                        <summary aria-label={"More actions for " + card.prompt}>•••</summary>
                        <button className="tool" onClick={() => deleteCard(card.id)}>Delete</button>
                      </details>
                    </>}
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
          </div>}

        </section>
      ) : (
        <section className="review-session">
          <div
            ref={reviewSurface}
            className="recall-paper study-paper-surface"
            data-subject={studySubject}
            data-paper-palette={selectedPaper?.icon}
          >
            <div className="recall-stage">
              <button type="button" className="recall-context" aria-haspopup="dialog"
                title="Review options" aria-label="Review options" aria-describedby="card-context"
                onClick={() => options.current?.showModal()}>
                <span id="card-context">
                  {topCard && !selectedPaper && dockSubjects.length > 1 && "All subjects · "}
                  {practice && "Practice · "}
                  {topCard ? currentSubject : selectedPaper?.name ?? "All subjects"}
                  {topCard?.topic && topCard.topic !== currentSubject ? " · " + topCard.topic : ""}
                  {topCard && <span className="recall-count"> · {doneInQueue + 1} of {doneInQueue + activeDeck.length}</span>}
                </span>
                <ChevronDown aria-hidden size={16} />
              </button>
              {topCard && (
                <button type="button" className="recall-focus-open" aria-label="Focus cards" title="Focus cards"
                  onClick={() => setFocusCards(true)}><Maximize2 aria-hidden size={18} /></button>
              )}
              {topCard && <StarButton className="recall-star" starred={starred.has(topCard.id)} onToggle={() => toggleStar(topCard.id)} />}
              {topCard && <progress className="recall-progress" aria-label="Cards reviewed" value={doneInQueue} max={doneInQueue + activeDeck.length} />}
              <div className="recall-scroll" key={topCard?.id ?? "complete"}>
                {topCard ? (
                  <button
                    type="button"
                    disabled={isPending && activeCardId === topCard.id}
                    aria-label={revealed ? "Answer shown" : "Reveal card"}
                    aria-describedby={revealed ? "study-question study-answer" : "study-question"}
                    onClick={() => {
                      if (suppressNextClick.current) {
                        suppressNextClick.current = false;
                        return;
                      }
                      reveal();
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
                    className="recall-content touch-pan-y [overflow-wrap:anywhere]"
                    style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)` }}
                  >
                    <span id="study-question" data-length={
                      topCard.prompt.length > 120 || topCard.prompt.includes("\n") ? "long" :
                        topCard.prompt.length > 58 ? "medium" : "short"
                    }>{topCard.prompt}</span>
                    {revealed && (
                      <span id="study-answer" ref={answer}
                        data-reading={topCard.answer.length > 125 || topCard.answer.includes("\n") || !!topCard.explanation}>
                        <span>{topCard.answer}</span>
                        {topCard.explanation && <span>{topCard.explanation}</span>}
                        {sourceLine(topCard) && <small>Source: {sourceLine(topCard)}</small>}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="recall-empty grid min-h-52 content-center justify-items-center gap-3 text-center">
                    <h2 aria-live="polite" tabIndex={-1} ref={completionHeading}>
                      {!localAllCards.length ? "No cards yet" :
                        !cardsInScope ? "No cards for this subject" :
                        filtersHideQueue && doneInQueue ? "This queue is complete" :
                        filtersHideQueue ? "No cards match these filters" :
                        practice ? "Practice complete" : "All caught up for now"}
                    </h2>
                    {done > 0 && !filtersHideQueue && (
                      <p className="recall-meta">{done} {done === 1 ? "card" : "cards"} {practice ? "practised" : "reviewed"} this visit.</p>
                    )}
                    {!localAllCards.length ? (
                      <button type="button" className="action" onClick={() => { setMode("manage"); setIsToolsOpen(true); }}>
                        Create or import cards
                      </button>
                    ) : !cardsInScope ? (
                      <p className="recall-meta">Select another subject or tap the active one again to see all cards.</p>
                    ) : filtersHideQueue ? (
                      <button type="button" className="action" onClick={clearFilters}>
                        Clear filters · {queue.length} remaining
                      </button>
                    ) : !practice && localAllCards.some(matchesFilters) ? (
                      <>
                        <p className="recall-meta">Practice won’t change your review schedule.</p>
                        <Link href="/study/notes" className="tool">Back to notes</Link>
                        <button type="button" className="action" onClick={() => {
                          setPractice(true);
                          setPractisedIds(new Set());
                          setOpenAnswers(new Set());
                        }}>Start practice</button>
                      </>
                    ) : null}
                  </div>

                )}
                {revealed && topCard && references(topCard.id)}
              </div>
              <div className="recall-actions">
                {topCard && (revealed ? (
                  reviewRatings.map(option => (
                    <button type="button" key={option.value} ref={option.value === 1 ? firstRating : undefined}
                      aria-keyshortcuts={option.key} title={option.label + " (" + option.key + ")"}
                      disabled={isPending && activeCardId === topCard.id}
                      data-grade={option.value}
                      onClick={() => review(topCard, option.value)}>
                      <span>{option.label}<kbd aria-hidden="true">{option.key}</kbd></span>
                      {(() => {
                        const next = nextIntervalLabel(topCard, option.value, new Date());
                        return next && <small className="recall-interval" aria-hidden="true">{next}</small>;
                      })()}
                    </button>
                  ))
                ) : (
                  <button type="button" onClick={reveal} ref={revealButton} className="primary" aria-keyshortcuts="Space">
                    Show answer
                  </button>
                ))}
              </div>
            </div>
            <ReviewSubjects subjects={dockSubjects} selected={studySubject} onSelect={switchPaper} />
            {focusCards && topCard && (
              <CardFocus card={topCard} revealed={revealed} busy={isPending && activeCardId === topCard.id}
                context={(topCard.topic && topCard.topic !== currentSubject ? currentSubject + " · " + topCard.topic : currentSubject) + " · " + (doneInQueue + 1) + " of " + (doneInQueue + activeDeck.length)}
                starred={starred.has(topCard.id)} onToggleStar={() => toggleStar(topCard.id)}
                intervalFor={rating => nextIntervalLabel(topCard, rating, new Date())}
                onReveal={reveal} onHide={() => setRevealed(false)}
                onGrade={rating => { if (activeDeck.length <= 1) setFocusCards(false); review(topCard, rating); }}
                onClose={() => setFocusCards(false)} />
            )}
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {topCard && (revealed ? "Answer: " + topCard.answer : "Question: " + topCard.prompt)}
            </span>
          </div>
          {error && <p role="alert">{error}</p>}
          <dialog ref={options} aria-label="Review options" className="recall-options">
            <div className="flex items-center justify-between gap-3">
              <h2>{practice ? "Practice" : "Today’s review"}</h2>
              <button type="button" aria-label="Close review options" onClick={() => options.current?.close()}>
                <X size={18} aria-hidden />
              </button>
            </div>
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {stats.map(([label, value]) => (
                <div key={label} className="flex gap-1.5">
                  <dt className="text-[var(--muted)]">{label}</dt><dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {localAllCards.length > 0 && <div className="grid min-w-0 gap-3 mt-3">
              <label className="grid min-w-0 gap-2 text-[13px] font-medium text-[color:var(--muted)]">
                Subject
                <select
                  value={studySubject}
                  onChange={(event) => changeSubject(event.target.value)}
                  className="w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-base normal-case tracking-normal text-[color:var(--foreground)] transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-soft)]"
                >
                  <option value={allStudySubjects}>All subjects</option>
                  {subjects.map(({ key, name }) => (
                    <option key={key} value={key}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="grid min-w-0 gap-2 text-[13px] font-medium text-[color:var(--muted)]">
                Chapter / deck
                <select
                  value={studyDeck}
                  onChange={(event) => {
                    setStudyDeck(event.target.value);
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
              <p className="text-xs leading-5 text-[color:var(--muted)]">
                {practice
                  ? "Practice ratings don’t change your schedule."
                  : `Up to ${data.counts.newPerDay} new cards a day.`}
              </p>
              {hasFilter && <button type="button" className="tool" onClick={() => {
                clearFilters();
                options.current?.close();
              }}>Clear filters</button>}
            </div>}
            {topCard && <p className="mt-3 text-sm text-[var(--muted)]">
              {topCard.deckTitle} · {originLabel(topCard)}{topCard.state === 0 && " · New"}
              {topCard.rank !== "N" && " · " + rankMeta[topCard.rank].hint}
              {revealed && " · Swipe left for Again, right for Good."}
            </p>}
            <div className="recall-option-actions">
              {topCard && <button type="button" onClick={() => {
                options.current?.close();
                setIsPreviewEditing(false);
                setPreviewCard(topCard);
              }}>
                <Tags aria-hidden size={18} /> {topCard.isOfficial ? "Tag this card" : "Tag or edit this card"}
              </button>}
              <button type="button" onClick={() => {
                options.current?.close();
                setMode("manage");
              }}>
                <Library aria-hidden size={18} /> Manage cards
              </button>
              {practice && <button type="button" onClick={() => {
                options.current?.close();
                setPractice(false);
                setPractisedIds(new Set());
                setOpenAnswers(new Set());
              }}><ArrowLeft aria-hidden size={18} /> Back to today’s review</button>}
            </div>
            <button type="button" className="action w-full mt-2" onClick={() => options.current?.close()}>Done</button>
          </dialog>
        </section>
      )}

      {mode !== "study" && error ? (
        <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
          {error}
        </p>
      ) : null}

      {previewCard ? (
        <div
          role="dialog" aria-label="Card details"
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
                    <label>Question<textarea
                      name="prompt"
                      required
                      rows={3}
                      defaultValue={previewCard.prompt}
                      className="mt-3 w-full resize-y rounded-[1rem] border border-black/10 bg-[#f7fbfa] px-4 py-3 text-2xl font-semibold leading-tight text-black"
                    /></label>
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
                  <label>Answer<textarea
                    name="answer"
                    required
                    rows={7}
                    defaultValue={previewCard.answer}
                    className="w-full resize-y bg-transparent text-sm leading-7 text-[#4c5d5a] dark:text-[var(--foreground-soft)] outline-none"
                  /></label>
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
