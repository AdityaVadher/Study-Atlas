import "server-only";

import type { Grade } from "ts-fsrs";

import { acceptedOptions, isAnyAnswerAccepted } from "@/lib/exam-answer";
import { scheduler, toFsrsCard, type ProgressRow } from "@/lib/study-cards";
import { createSupabaseAdminClient } from "@/lib/supabase";
import type { McqSet, StudyCardRecord } from "@/lib/types";

/** MCQs handed to the Cards page at a time. */
export const MCQ_SET_SIZE = 20;
const PAGE_SIZE = 1000;
const PROGRESS_COLUMNS = "due,stability,difficulty,elapsed_days,scheduled_days,learning_steps,reps,lapses,state,last_review";
const QUESTION_COLUMNS = "id,source_label,number,topic,body,options,correct_option,document_id,document_page,source_url,created_at," +
  "catalog_subjects!inner(code,name,courses!inner(is_published)),catalog_chapters(id,number,title),exam_cases(title,body)";

type QuestionRow = {
  id: string;
  source_label: string;
  number: string;
  topic: string;
  body: string;
  options: unknown;
  correct_option: string | null;
  document_id: string | null;
  document_page: number | null;
  source_url: string | null;
  created_at: string;
  catalog_subjects: { code: string; name: string };
  catalog_chapters: { id: string; number: string; title: string } | null;
  exam_cases: { title: string; body: string } | null;
};

function client() {
  const supabase = createSupabaseAdminClient();
  if (!supabase) throw new Error("Supabase admin client is not configured.");
  return supabase;
}

async function allPages<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

function toRecord(row: QuestionRow, progress: ProgressRow | null): StudyCardRecord {
  const options = Array.isArray(row.options) ? row.options.map(String) : [];
  const accepted = acceptedOptions(row.correct_option);
  const chapter = row.catalog_chapters;
  return {
    id: row.id,
    isOfficial: true,
    materialId: null,
    deckTitle: [row.catalog_subjects.code, chapter && `Ch ${chapter.number} ${chapter.title}`].filter(Boolean).join(" · "),
    subjectCode: row.catalog_subjects.code,
    subjectName: row.catalog_subjects.name,
    chapterId: chapter?.id ?? null,
    chapterNumber: chapter?.number ?? null,
    chapterTitle: chapter?.title ?? null,
    topic: [row.source_label, row.number && `Q${row.number}`].filter(Boolean).join(" "),
    prompt: row.body,
    answer: isAnyAnswerAccepted(row.correct_option)
      ? "ICAI gave marks for any answer to this question."
      : accepted.map((letter) => `(${letter}) ${options["abcdef".indexOf(letter)] ?? ""}`.trim()).join(" or "),
    explanation: null,
    sourceExcerpt: "",
    sourcePage: null,
    origin: "official",
    contentVersion: 1,
    rank: "N",
    dueAt: progress?.due ?? row.created_at,
    state: Number(progress?.state ?? 0),
    stability: Number(progress?.stability ?? 0),
    difficulty: Number(progress?.difficulty ?? 0),
    reps: Number(progress?.reps ?? 0),
    lapses: Number(progress?.lapses ?? 0),
    lastReviewedAt: progress?.last_review ?? null,
    createdAt: row.created_at,
    mcq: {
      options,
      correctOption: row.correct_option,
      caseTitle: row.exam_cases?.title ?? "",
      caseBody: row.exam_cases?.body ?? "",
      paperHref: row.document_id
        ? `/study/files/${row.document_id}${row.document_page ? `?page=${row.document_page}` : ""}`
        : row.source_url,
    },
  };
}

/** The next MCQs to answer: ones due again first, then unseen ones in paper order. */
export async function listMcqCards(userId: string, scope: { subjectCode?: string; chapterId?: string }): Promise<McqSet> {
  const supabase = client();
  const [questions, progress] = await Promise.all([
    allPages<{ id: string }>((from, to) => {
      let query = supabase
        .from("exam_questions")
        .select("id,catalog_subjects!inner(code,courses!inner(is_published))")
        .eq("kind", "mcq")
        .eq("catalog_subjects.courses.is_published", true);
      if (scope.subjectCode) query = query.eq("catalog_subjects.code", scope.subjectCode);
      if (scope.chapterId) query = query.eq("chapter_id", scope.chapterId);
      return query.order("subject_id").order("sort_order").order("id").range(from, to);
    }),
    allPages<ProgressRow & { question_id: string }>((from, to) =>
      supabase
        .from("exam_question_progress")
        .select("question_id," + PROGRESS_COLUMNS)
        .eq("user_id", userId)
        .order("question_id")
        .range(from, to)),
  ]);

  const progressById = new Map(progress.map((row) => [row.question_id, row]));
  const now = Date.now();
  const due = questions
    .filter(({ id }) => new Date(progressById.get(id)?.due ?? Infinity).getTime() <= now)
    .sort((a, b) => new Date(progressById.get(a.id)!.due).getTime() - new Date(progressById.get(b.id)!.due).getTime());
  const unseen = questions.filter(({ id }) => !progressById.has(id));
  const ids = [...due, ...unseen].slice(0, MCQ_SET_SIZE).map(({ id }) => id);
  if (!ids.length) return { cards: [], available: 0, total: questions.length };

  const { data, error } = await supabase.from("exam_questions").select(QUESTION_COLUMNS).in("id", ids);
  if (error) throw new Error(error.message);
  const rows = new Map((data as unknown as QuestionRow[]).map((row) => [row.id, row]));
  return {
    cards: ids.flatMap((id) => {
      const row = rows.get(id);
      return row ? [toRecord(row, progressById.get(id) ?? null)] : [];
    }),
    available: due.length + unseen.length,
    total: questions.length,
  };
}

/** Schedules an MCQ from its grade, the same way as a flashcard. */
export async function reviewMcqCard(userId: string, input: { questionId: string; rating: number }) {
  const supabase = client();
  const [question, progress] = await Promise.all([
    supabase
      .from("exam_questions")
      .select("id,catalog_subjects!inner(courses!inner(is_published))")
      .eq("id", input.questionId)
      .eq("kind", "mcq")
      .eq("catalog_subjects.courses.is_published", true)
      .maybeSingle(),
    supabase
      .from("exam_question_progress")
      .select(PROGRESS_COLUMNS)
      .eq("user_id", userId)
      .eq("question_id", input.questionId)
      .maybeSingle(),
  ]);
  if (question.error || progress.error) throw new Error((question.error ?? progress.error)!.message);
  if (!question.data) throw new Error("I couldn't find that MCQ anymore.");

  const now = new Date();
  const { card } = scheduler.next(toFsrsCard(progress.data as ProgressRow | null, now), now, input.rating as Grade);
  const { error } = await supabase.from("exam_question_progress").upsert(
    {
      user_id: userId,
      question_id: input.questionId,
      due: card.due.toISOString(),
      stability: card.stability,
      difficulty: card.difficulty,
      elapsed_days: card.elapsed_days,
      scheduled_days: card.scheduled_days,
      learning_steps: card.learning_steps,
      reps: card.reps,
      lapses: card.lapses,
      state: card.state,
      last_review: (card.last_review ?? now).toISOString(),
      updated_at: now.toISOString(),
    },
    { onConflict: "user_id,question_id" },
  );
  if (error) throw new Error(error.message);
}
