import "server-only";

import { createEmptyCard, fsrs, type Card as FsrsCard, type Grade, State } from "ts-fsrs";

import { createSupabaseAdminClient } from "@/lib/supabase";
import type { CardOrigin, CardRank, FlashcardDraft, StudyCardRecord } from "@/lib/types";

/** How many never-seen cards a student starts per day. Reviews that are due are always shown. */
export const NEW_CARDS_PER_DAY = 20;

/** Students are in India; "today" for streaks and the new-card limit starts at midnight IST. */
const DAY_OFFSET_MINUTES = 330;

const PAGE_SIZE = 1000;

export const scheduler = fsrs({ enable_fuzz: true });

type StudyCardRow = {
  id: string;
  is_official: boolean;
  material_id: string | null;
  material_title: string | null;
  subject_code: string | null;
  subject_name: string | null;
  chapter_id: string | null;
  chapter_number: string | null;
  chapter_title: string | null;
  topic: string | null;
  prompt: string;
  answer: string;
  explanation: string | null;
  source_excerpt: string | null;
  source_page: number | null;
  origin: CardOrigin;
  content_version: number;
  rank: CardRank;
  due: string;
  state: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  last_review: string | null;
  created_at: string;
};

export type ProgressRow = {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
};

export type ReviewDay = {
  date: string;
  reviews: number;
  averageRating: number;
};

function client() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

/** Start of the current study day (midnight IST) as a UTC instant. */
export function studyDayStart(now = new Date()) {
  const shifted = new Date(now.getTime() + DAY_OFFSET_MINUTES * 60_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - DAY_OFFSET_MINUTES * 60_000);
}

function studyDayKey(isoDate: string) {
  return new Date(new Date(isoDate).getTime() + DAY_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

function deckTitle(row: StudyCardRow) {
  if (row.is_official) {
    const chapter = [row.chapter_number ? `Ch ${row.chapter_number}` : null, row.chapter_title].filter(Boolean).join(" ");
    return [row.subject_code, chapter].filter(Boolean).join(" · ") || "Official deck";
  }

  return row.material_title ?? "Personal flashcards";
}

function toRecord(row: StudyCardRow): StudyCardRecord {
  return {
    id: row.id,
    isOfficial: row.is_official,
    materialId: row.material_id,
    deckTitle: deckTitle(row),
    subjectCode: row.subject_code,
    subjectName: row.subject_name,
    chapterId: row.chapter_id,
    chapterNumber: row.chapter_number,
    chapterTitle: row.chapter_title,
    topic: row.topic ?? "",
    prompt: row.prompt,
    answer: row.answer,
    explanation: row.explanation,
    sourceExcerpt: row.source_excerpt ?? "",
    sourcePage: row.source_page,
    origin: row.origin,
    contentVersion: Number(row.content_version ?? 1),
    rank: row.rank ?? "N",
    dueAt: row.due,
    state: Number(row.state ?? 0),
    stability: Number(row.stability ?? 0),
    difficulty: Number(row.difficulty ?? 0),
    reps: Number(row.reps ?? 0),
    lapses: Number(row.lapses ?? 0),
    lastReviewedAt: row.last_review,
    createdAt: row.created_at,
  };
}

/** Every card the student can see (their own + official cards in published courses), in deck order. */
export async function listStudyCards(userId: string): Promise<StudyCardRecord[]> {
  const supabase = client();
  const cards: StudyCardRecord[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase.rpc("study_card_rows", {
      p_user_id: userId,
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data ?? []) as StudyCardRow[];
    cards.push(...rows.map(toRecord));

    if (rows.length < PAGE_SIZE) {
      return cards;
    }
  }
}

/** Official cards that cite a past paper, RTP or MTP. Every other official card is from the study material. */
export async function listPastPaperCardIds(): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client()
      .from("study_cards")
      .select("id")
      .is("owner_id", null)
      .eq("source_kind", "exam")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((row) => String(row.id)));
    if ((data?.length ?? 0) < PAGE_SIZE) return ids;
  }
}

/** Today's queue: due reviews first, then new cards up to the daily new-card limit. */
export async function listDueStudyCards(userId: string, limit = 50): Promise<StudyCardRecord[]> {
  const { data, error } = await client().rpc("study_due_queue", {
    p_user_id: userId,
    p_limit: limit,
    p_new_per_day: NEW_CARDS_PER_DAY,
    p_day_start: studyDayStart().toISOString(),
  });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as StudyCardRow[]).map(toRecord);
}

export async function getStudyCardCounts(userId: string) {
  const { data, error } = await client().rpc("study_card_counts", {
    p_user_id: userId,
    p_new_per_day: NEW_CARDS_PER_DAY,
    p_day_start: studyDayStart().toISOString(),
  });

  if (error) {
    throw new Error(error.message);
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | { total_cards: number; due_reviews: number; new_cards: number; new_available: number }
    | undefined;

  const dueReviews = Number(row?.due_reviews ?? 0);
  const newAvailable = Number(row?.new_available ?? 0);

  return {
    totalCards: Number(row?.total_cards ?? 0),
    dueReviews,
    newCards: Number(row?.new_cards ?? 0),
    newAvailable,
    /** What the student has to do today. */
    dueToday: dueReviews + newAvailable,
    newPerDay: NEW_CARDS_PER_DAY,
  };
}

export async function getStudyCard(userId: string, cardId: string): Promise<StudyCardRecord | null> {
  const { data, error } = await client()
    .rpc("study_visible_cards", { p_user_id: userId })
    .eq("id", cardId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? toRecord(data as StudyCardRow) : null;
}

async function requireOwnCard(userId: string, cardId: string) {
  const { data, error } = await client()
    .from("study_cards")
    .select("id")
    .eq("id", cardId)
    .eq("owner_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error("You can only change flashcards you created.");
  }
}

async function requireOwnMaterial(userId: string, materialId: string | null) {
  if (!materialId) {
    return;
  }

  const { data, error } = await client()
    .from("materials")
    .select("id")
    .eq("id", materialId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error("Choose a material from your own workspace.");
  }
}

type PersonalCardInput = FlashcardDraft & { materialId: string | null };

function personalCardRow(userId: string, input: PersonalCardInput) {
  return {
    owner_id: userId,
    material_id: input.materialId,
    topic: input.topic,
    prompt: input.prompt,
    answer: input.answer,
    source_excerpt: input.sourceExcerpt,
    origin: "human" as const,
  };
}

async function writeRanks(userId: string, ranks: Array<{ cardId: string; rank: CardRank }>) {
  const nonDefault = ranks.filter((entry) => entry.rank !== "N");

  if (nonDefault.length === 0) {
    return;
  }

  const { error } = await client()
    .from("card_progress")
    .upsert(
      nonDefault.map((entry) => ({ user_id: userId, card_id: entry.cardId, rank: entry.rank })),
      { onConflict: "user_id,card_id" },
    );

  if (error) {
    throw new Error(error.message);
  }
}

export async function createPersonalCards(userId: string, cards: PersonalCardInput[]) {
  if (cards.length === 0) {
    return 0;
  }

  for (const materialId of new Set(cards.map((card) => card.materialId))) {
    await requireOwnMaterial(userId, materialId);
  }

  const { data, error } = await client()
    .from("study_cards")
    .insert(cards.map((card) => personalCardRow(userId, card)))
    .select("id");

  if (error) {
    throw new Error(error.message);
  }

  const ids = (data ?? []).map((row) => String(row.id));
  await writeRanks(
    userId,
    ids.map((cardId, index) => ({ cardId, rank: cards[index]?.rank ?? "N" })),
  );

  return ids.length;
}

export async function updatePersonalCard(userId: string, cardId: string, input: PersonalCardInput) {
  await requireOwnCard(userId, cardId);
  await requireOwnMaterial(userId, input.materialId);

  const { error } = await client()
    .from("study_cards")
    .update({ ...personalCardRow(userId, input), updated_at: new Date().toISOString() })
    .eq("id", cardId)
    .eq("owner_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  if (input.rank) {
    await setCardRank(userId, cardId, input.rank);
  }
}

export async function deletePersonalCard(userId: string, cardId: string) {
  const { error } = await client().from("study_cards").delete().eq("id", cardId).eq("owner_id", userId);

  if (error) {
    throw new Error(error.message);
  }
}

/** Deletes the student's own cards only. Official cards and their progress stay. */
export async function deleteAllPersonalCards(userId: string) {
  const { count, error } = await client()
    .from("study_cards")
    .delete({ count: "exact" })
    .eq("owner_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

/** The S/A/B/C tag is the student's own label, so it works on official cards too. */
export async function setCardRank(userId: string, cardId: string, rank: CardRank) {
  const card = await getStudyCard(userId, cardId);

  if (!card) {
    throw new Error("I couldn't find that flashcard anymore.");
  }

  const { error } = await client()
    .from("card_progress")
    .upsert({ user_id: userId, card_id: cardId, rank, updated_at: new Date().toISOString() }, { onConflict: "user_id,card_id" });

  if (error) {
    throw new Error(error.message);
  }
}

export function toFsrsCard(progress: ProgressRow | null, now: Date): FsrsCard {
  // A progress row that only holds a rank (state New, never reviewed) schedules like an empty card.
  if (!progress || (progress.state === State.New && progress.reps === 0)) {
    return createEmptyCard(now);
  }

  return {
    due: new Date(progress.due),
    stability: Number(progress.stability),
    difficulty: Number(progress.difficulty),
    elapsed_days: Number(progress.elapsed_days),
    scheduled_days: Number(progress.scheduled_days),
    learning_steps: Number(progress.learning_steps),
    reps: Number(progress.reps),
    lapses: Number(progress.lapses),
    state: Number(progress.state) as State,
    last_review: progress.last_review ? new Date(progress.last_review) : undefined,
  };
}

export async function reviewStudyCard(
  userId: string,
  input: { cardId: string; rating: number; durationMs?: number | null },
): Promise<StudyCardRecord> {
  if (![1, 2, 3, 4].includes(input.rating)) {
    throw new Error("Choose Again, Hard, Good or Easy.");
  }

  const card = await getStudyCard(userId, input.cardId);

  if (!card) {
    throw new Error("I couldn't find that flashcard anymore.");
  }

  const supabase = client();
  const { data: progress, error: progressError } = await supabase
    .from("card_progress")
    .select("due,stability,difficulty,elapsed_days,scheduled_days,learning_steps,reps,lapses,state,last_review")
    .eq("user_id", userId)
    .eq("card_id", input.cardId)
    .maybeSingle();

  if (progressError) {
    throw new Error(progressError.message);
  }

  const now = new Date();
  const before = toFsrsCard(progress as ProgressRow | null, now);
  const { card: after, log } = scheduler.next(before, now, input.rating as Grade);

  const { error: upsertError } = await supabase.from("card_progress").upsert(
    {
      user_id: userId,
      card_id: input.cardId,
      due: after.due.toISOString(),
      stability: after.stability,
      difficulty: after.difficulty,
      elapsed_days: after.elapsed_days,
      scheduled_days: after.scheduled_days,
      learning_steps: after.learning_steps,
      reps: after.reps,
      lapses: after.lapses,
      state: after.state,
      last_review: (after.last_review ?? now).toISOString(),
      updated_at: now.toISOString(),
    },
    { onConflict: "user_id,card_id" },
  );

  if (upsertError) {
    throw new Error(upsertError.message);
  }

  const { error: logError } = await supabase.from("card_reviews").insert({
    user_id: userId,
    card_id: input.cardId,
    card_content_version: card.contentVersion,
    rating: log.rating,
    state: log.state,
    due: log.due.toISOString(),
    stability: log.stability,
    difficulty: log.difficulty,
    elapsed_days: log.elapsed_days,
    last_elapsed_days: log.last_elapsed_days,
    scheduled_days: log.scheduled_days,
    learning_steps: log.learning_steps,
    reviewed_at: log.review.toISOString(),
    duration_ms: input.durationMs && input.durationMs > 0 ? Math.min(Math.round(input.durationMs), 3_600_000) : null,
  });

  if (logError) {
    throw new Error(logError.message);
  }

  return {
    ...card,
    dueAt: after.due.toISOString(),
    state: after.state,
    stability: after.stability,
    difficulty: after.difficulty,
    reps: after.reps,
    lapses: after.lapses,
    lastReviewedAt: (after.last_review ?? now).toISOString(),
  };
}

/** Reviews per study day (IST), newest `limit` days with activity. Ratings are FSRS 1–4. */
export async function listReviewDays(userId: string, limit = 120): Promise<ReviewDay[]> {
  const supabase = client();
  const since = new Date(studyDayStart().getTime() - limit * 86_400_000).toISOString();
  const totals = new Map<string, { reviews: number; ratingTotal: number }>();

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("card_reviews")
      .select("rating,reviewed_at")
      .eq("user_id", userId)
      .gte("reviewed_at", since)
      .order("reviewed_at", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data ?? []) as Array<{ rating: number; reviewed_at: string }>;

    for (const row of rows) {
      const date = studyDayKey(row.reviewed_at);
      const current = totals.get(date) ?? { reviews: 0, ratingTotal: 0 };
      current.reviews += 1;
      current.ratingTotal += Number(row.rating ?? 0);
      totals.set(date, current);
    }

    if (rows.length < PAGE_SIZE) {
      break;
    }
  }

  return Array.from(totals.entries())
    .map(([date, day]) => ({
      date,
      reviews: day.reviews,
      averageRating: Number((day.ratingTotal / Math.max(day.reviews, 1)).toFixed(2)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-limit);
}

export async function reviewWindow(userId:string, since:Date){
 const logs: {card_id:string;rating:number;reviewed_at:string}[]=[];
 const db=client();
 for(let offset=0;;offset+=PAGE_SIZE){
  const {data,error}=await db.from("card_reviews").select("card_id,rating,reviewed_at").eq("user_id",userId)
  .gte("reviewed_at",since.toISOString()).order("reviewed_at").order("id").range(offset,offset+PAGE_SIZE-1);
  if(error)throw new Error(error.message);
  logs.push(...data);
  if(data.length<PAGE_SIZE)return logs;
 }
}
