import {studyDate} from "@/lib/study-date";
import "server-only";

import { addDays, differenceInCalendarDays, format, startOfWeek, subDays } from "date-fns";
import { planSchema, planStart, todayInIndia } from "./study-plan";
import { revalidateTag, unstable_cache } from "next/cache";
import { z } from "zod";

import {
  aggregateTopicInsights,
  buildNotes,
  buildPaperInsights,
  buildPaperInsightsFromTopics,
  createPreview,
  summarizeText,
  wordCount,
} from "@/lib/analysis";
import { generateNotesWithLLM } from "@/lib/llm-study";
import {
  deleteSupabaseCourseChapter,
  deleteSupabaseCourseChapters,
  deleteSupabaseCourseSubject,
  ensureSupabaseCourseTrackSeeded,
  seedSupabaseCourseTrack,
  insertSupabaseCourseChapter,
  insertSupabaseCourseSubject,
  listSupabaseCourseSubjects,
  updateSupabaseCourseChapterProgress,
} from "@/lib/supabase-course-track";
import {
  deleteSupabaseMaterial,
  getOrCreateSupabaseFolder,
  getSupabaseMaterialDetailById,
  hasSupabaseFolder,
  insertSupabaseMaterial,
  listSupabaseFolders,
  listSupabaseMaterialDetails,
  listSupabaseMaterials,
} from "@/lib/supabase-materials";
import {
  deleteSupabaseLectureNote,
  insertSupabaseLectureNote,
  listSupabaseLectureNotes,
} from "@/lib/supabase-lecture-notes";
import {
  deleteSupabaseAnalysesForMaterial,
  listSupabaseAnalysesByKindForUser,
  upsertSupabaseAnalysis,
} from "@/lib/supabase-study-artifacts";
import {
  createPersonalCards,
  deleteAllPersonalCards,
  deletePersonalCard,
  getStudyCardCounts,
  listDueStudyCards,
  listPastPaperCardIds,
  listReviewDays,
  listStudyCards,
  reviewStudyCard,
  setCardRank,
  updatePersonalCard,
} from "@/lib/study-cards";
import {
  getSupabaseAppSettings,
  getSupabasePomodoroTotals,
  getSupabaseStudyTimeByPaper,
  insertSupabasePomodoroSession,
  summarizePomodoroDays,
  listSupabasePomodoroSessions,
  listSupabaseStudyDays,
  updateSupabaseAppSettings,
  upsertSupabaseStudyDay,
} from "@/lib/supabase-productivity";
import { studySubjectKey } from "@/lib/study-subjects";
import { resolveFocusSubject } from "@/lib/study-time";
import { getLlmStatus, hasAnyLlmProvider } from "@/lib/llm-providers";
import { buildNotebookHtml } from "@/lib/notebook";
import { timed } from "@/lib/perf";
import { deleteStoredObject, storeObject } from "@/lib/storage";
import {
  chapterDifficulties,
  materialCategories,
  type AppOverviewData,
  type AppSettings,
  cardRanks,
  type CardRank,
  type CourseTrackData,
  type CourseTrackPageData,
  type CourseSubjectRecord,
  type DashboardData,
  type FlashcardDraft,
  type FlashcardsPageData,
  type LibraryPageData,
  type LlmProvider,
  type MaterialCategory,
  type MaterialDetail,
  type MaterialRecord,
  type NotesAnalysis,
  type NotesPageData,
  type PaperInsightsAnalysis,
  type PaperTopicsAnalysis,
  type RevisionQueueItem,
  type PomodoroDaySummary,
  type PomodoroSessionRecord,
  type ReviewCalendarData,
  type StudyCardRecord,
  type StudyDayRecord,
  type SummaryAnalysis,
  type SummariesPageData,
} from "@/lib/types";

type ReviewDaySummary = {
  date: string;
  reviews: number;
  averageRating: number;
};

const userDataCacheSeconds = 90;

function userDataCacheTag(userId: string) {
  return `study-atlas:user:${userId}`;
}

function userDataPageCacheTag(userId: string, page: string) {
  return `study-atlas:user:${userId}:${page}`;
}

function cachedUserData<T>(userId: string, page: string, loader: () => Promise<T>) {
  return unstable_cache(loader, ["study-atlas", "user-data", page, userId], {
    revalidate: userDataCacheSeconds,
    tags: [userDataCacheTag(userId), userDataPageCacheTag(userId, page)],
  })();
}

export function invalidateUserDataCache(userId: string) {
  revalidateTag(userDataCacheTag(userId), { expire: 0 });
}

const createMaterialSchema = z.object({
  title: z.string().trim().min(2, "Give this upload a short title."),
  subject: z.string().trim().optional(),
  category: z.enum(materialCategories),
  pastedText: z.string().optional(),
  folderId: z.string().trim().optional(),
  folderName: z.string().trim().optional(),
});

const reviewSchema = z.object({
  cardId: z.string().uuid(),
  rating: z.number().int().min(1).max(4),
  durationMs: z.number().int().min(0).optional(),
});

const studyDaySchema = z.object({
  date: z.iso.date(),
  expected: z.iso.datetime({offset:true}).nullable().optional(),
  tasks: z
    .array(
      z.object({
        id: z.string().trim().optional(),
        text: z.string().trim().min(1).max(500),
        completed: z.boolean().optional(),
        carriedFromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        priority: z.enum(["normal", "important"]).optional(),
      }),
    )
    .max(80)
    .optional(),
});

const pomodoroSessionSchema = z.object({
  task: z.object({id:z.string().min(1),date:z.iso.date()}).optional(),
  sessionId: z.uuid().optional(),
  owner: z.uuid().optional(),
  completedAt: z.iso.datetime().refine(value => Date.parse(value) <= Date.now() + 300000).optional(),
  intention: z.string().trim().max(500).optional(),
  /** Paper key chosen in Focus, or "all". */
  subject: z.string().trim().max(100).optional(),
  focusMinutes: z.number().int().min(1).max(240),
  breakMinutes: z.number().int().min(1).max(120),
});

const manualCardSchema = z.object({
  topic: z.string().trim().min(2, "Add a topic for the card."),
  prompt: z.string().trim().min(8, "Write a question or prompt for the card."),
  answer: z.string().trim().min(2, "Add the answer."),
  sourceExcerpt: z.string().trim().min(2, "Add a short source or memory cue."),
  materialId: z.string().trim().optional(),
  rank: z.enum(cardRanks).optional(),
});

async function mirrorAnalysisToSupabase(userId: string, materialId: string, kind: string, title: string, payload: unknown) {
  await upsertSupabaseAnalysis({ userId, materialId, kind, title, payload });
}

async function mirrorMaterialToSupabase(userId: string, material: MaterialDetail | MaterialRecord) {
  const content = "content" in material ? material.content : (await getSupabaseMaterialDetailById(material.id, userId))?.content ?? material.preview;
  await insertSupabaseMaterial({
    id: material.id,
    userId,
    title: material.title,
    subject: material.subject,
    category: material.category,
    folderId: material.folderId,
    fileName: material.fileName,
    mimeType: material.mimeType,
    filePath: material.filePath,
    preview: material.preview,
    content,
    wordCount: material.wordCount,
    createdAt: material.createdAt,
  });
}

async function getMaterialForUser(userId: string, materialId: string): Promise<MaterialDetail | null> {
  return getSupabaseMaterialDetailById(materialId, userId);
}

async function buildGuidesForUser(userId: string, materials: MaterialRecord[]) {
  const [summaryRows, noteRows, notebookRows] = await Promise.all([
    listSupabaseAnalysesByKindForUser<SummaryAnalysis>("summary", userId),
    listSupabaseAnalysesByKindForUser<NotesAnalysis>("notes", userId),
    listSupabaseAnalysesByKindForUser<{ html: string }>("notebook-html", userId),
  ]);
  const summaries = new Map(summaryRows.map((entry) => [entry.materialId, entry.payload]));
  const notes = new Map(noteRows.map((entry) => [entry.materialId, entry.payload]));
  const notebookHtml = new Map(notebookRows.map((entry) => [entry.materialId, entry.payload.html]));

  return materials
    .filter((material) => summaries.has(material.id) || notes.has(material.id))
    .map((material) => ({
      materialId: material.id,
      materialTitle: material.title,
      category: material.category,
      summary: summaries.get(material.id) ?? null,
      notes: notes.get(material.id) ?? null,
      notebookHtml:
        notebookHtml.get(material.id) ??
        buildNotebookHtml({
          title: material.title,
          summary: summaries.get(material.id) ?? null,
          notes: notes.get(material.id) ?? null,
        }),
    }));
}

const courseSubjectSchema = z.object({
  name: z.string().trim().min(2, "Add a subject name."),
});

const courseChapterSchema = z.object({
  subjectId: z.string().min(1, "Choose a subject."),
  title: z.string().trim().min(2, "Add a chapter name."),
});

const courseChapterProgressSchema = z.object({
  id: z.string().min(1),
  difficulty: z.enum(chapterDifficulties).optional(),
  lectureDone: z.boolean().optional(),
  revision1Done: z.boolean().optional(),
  revision2Done: z.boolean().optional(),
  revision3Done: z.boolean().optional(),
});

const lectureNoteSchema = z.object({
  title: z.string().trim().min(2, "Give this note a title."),
  folderId: z.string().trim().optional(),
  folderName: z.string().trim().optional(),
  materialId: z.string().trim().optional(),
  driveUrl: z.string().trim().optional(),
  noteText: z.string().trim().optional(),
});

const appSettingsSchema = z.object({
  weeklyFocusHours: z.number().min(0).max(168).multipleOf(0.5).optional(),
  monthlyFocusHours: z.number().min(0).max(744).multipleOf(0.5).optional(),
  dailyFocusMinutes: z.number().int().min(15).max(720),
  weeklyReviewTarget: z.number().int().min(1).max(1000),
  weeklyPomodoroTarget: z.number().int().min(1).max(200),
});

function isPaperCategory(category: MaterialCategory) {
  return category === "past-paper" || category === "question-bank";
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function chapterStepCompletion(chapter: {
  lectureDone: boolean;
  revision1Done: boolean;
  revision2Done: boolean;
  revision3Done: boolean;
}) {
  return (
    Number(chapter.lectureDone) +
    Number(chapter.revision1Done) +
    Number(chapter.revision2Done) +
    Number(chapter.revision3Done)
  );
}

function normalizeTerms(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((term) => term.length >= 3);
}

async function refreshPaperInsights(userId: string) {
  const materials = await listSupabaseMaterialDetails(userId);
  const textbooks = materials.filter((material) => material.category === "textbook");
  const papers = materials.filter((material) => isPaperCategory(material.category));
  const paperTopics = new Map(
    (await listSupabaseAnalysesByKindForUser<PaperTopicsAnalysis>("paper-topics", userId)).map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );

  await Promise.all(papers.map((paper) => {
    const rawTopics = paperTopics.get(paper.id);
    const insights =
      rawTopics && rawTopics.topics.length > 0
        ? buildPaperInsightsFromTopics(rawTopics.topics, textbooks)
        : buildPaperInsights(paper, textbooks);
    return upsertSupabaseAnalysis({
      userId,
      materialId: paper.id,
      kind: "paper-insights",
      title: `${paper.title} topic map`,
      payload: insights,
    });
  }));
}

export async function createMaterial(input: {
  userId: string;
  title: string;
  subject?: string;
  category: MaterialCategory;
  file: File | null;
  pastedText: string;
  folderId?: string;
  folderName?: string;
}) {
  const parsed = createMaterialSchema.parse({
    title: input.title,
    subject: input.subject,
    category: input.category,
    pastedText: input.pastedText,
    folderId: input.folderId,
    folderName: input.folderName,
  });

  const { extractTextFromSubmission } = await import("@/lib/extract");
  const extracted = await extractTextFromSubmission({
    file: input.file,
    pastedText: parsed.pastedText ?? "",
  });

  if (wordCount(extracted.content) < 40) {
    throw new Error(
      "This upload is a bit too short to generate useful flashcards and topic links. Add more text or a fuller scan.",
    );
  }

  let folderId = parsed.folderId?.trim() || null;

  const folder =
    parsed.folderName && parsed.folderName.trim()
      ? await getOrCreateSupabaseFolder(input.userId, parsed.folderName)
      : null;
  folderId = folder?.id ?? folderId;

  if (folderId && !(await hasSupabaseFolder(input.userId, folderId))) {
    throw new Error("Choose a folder from your own workspace.");
  }

  const material: MaterialDetail = {
    id: crypto.randomUUID(),
    title: parsed.title,
    subject: parsed.subject?.trim() || null,
    category: parsed.category,
    folderId,
    folderName: folder?.name ?? null,
    fileName: extracted.fileName,
    mimeType: extracted.mimeType,
    filePath: extracted.filePath,
    preview: createPreview(extracted.content),
    content: extracted.content,
    wordCount: wordCount(extracted.content),
    createdAt: new Date().toISOString(),
  };

  await insertSupabaseMaterial({
    id: material.id,
    userId: input.userId,
    title: material.title,
    subject: material.subject,
    category: material.category,
    folderId,
    fileName: material.fileName,
    mimeType: material.mimeType,
    filePath: material.filePath,
    preview: material.preview,
    content: extracted.content,
    wordCount: material.wordCount,
    createdAt: material.createdAt,
  });

  const summary: SummaryAnalysis = {
    bullets: summarizeText(extracted.content, 5),
  };
  const notes: NotesAnalysis = {
    sections: buildNotes(extracted.content, 4),
  };

  const notebookPayload = { html: buildNotebookHtml({ title: material.title, summary, notes }) };

  await Promise.all([
    mirrorAnalysisToSupabase(input.userId, material.id, "summary", `${material.title} summary`, summary),
    mirrorAnalysisToSupabase(input.userId, material.id, "notes", `${material.title} notes`, notes),
    mirrorAnalysisToSupabase(input.userId, material.id, "notebook-html", `${material.title} notebook`, notebookPayload),
  ]);

  await refreshPaperInsights(input.userId);
  invalidateUserDataCache(input.userId);

  return material;
}

export async function getDashboardDataForUser(userId: string): Promise<DashboardData> {
  const [materials, summariesRows, notesRows, notebookRows, paperInsightRows, dueCards, cardCounts] = await Promise.all([
    timed("dashboard.materials", () => listSupabaseMaterials(userId)),
    timed("dashboard.summaries", () => listSupabaseAnalysesByKindForUser<SummaryAnalysis>("summary", userId)),
    timed("dashboard.notes", () => listSupabaseAnalysesByKindForUser<NotesAnalysis>("notes", userId)),
    timed("dashboard.notebookHtml", () => listSupabaseAnalysesByKindForUser<{ html: string }>("notebook-html", userId)),
    timed("dashboard.paperInsights", () => listSupabaseAnalysesByKindForUser<PaperInsightsAnalysis>("paper-insights", userId)),
    timed("dashboard.dueCards", () => listDueStudyCards(userId, 8)),
    timed("dashboard.cardCounts", () => getStudyCardCounts(userId)),
  ]);
  const summaries = new Map(
    summariesRows.map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notes = new Map(
    notesRows.map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notebookHtml = new Map(
    notebookRows.map((entry) => [
      entry.materialId,
      entry.payload.html,
    ]),
  );
  const paperInsights = paperInsightRows.map((entry) => entry.payload);

  return {
    stats: {
      textbooks: materials.filter((material) => material.category === "textbook").length,
      papers: materials.filter((material) => material.category === "past-paper").length,
      questionBanks: materials.filter((material) => material.category === "question-bank").length,
      totalCards: cardCounts.totalCards,
      dueCards: cardCounts.dueToday,
    },
    llm: getLlmStatus(),
    materials,
    studyGuides: materials
      .filter((material) => summaries.has(material.id) || notes.has(material.id))
      .slice(0, 3)
      .map((material) => ({
        materialId: material.id,
        materialTitle: material.title,
        category: material.category,
        summary: summaries.get(material.id) ?? null,
        notes: notes.get(material.id) ?? null,
        notebookHtml:
          notebookHtml.get(material.id) ??
          buildNotebookHtml({
            title: material.title,
            summary: summaries.get(material.id) ?? null,
            notes: notes.get(material.id) ?? null,
          }),
    })),
    topicInsights: aggregateTopicInsights(paperInsights),
    dueCards,
  };
}

function buildReviewCalendarData(input: {
  userId: string;
  settings: AppSettings;
  studyDays: StudyDayRecord[];
  pomodoroDays: PomodoroDaySummary[];
  pomodoroSessions: PomodoroSessionRecord[];
  totalPomodoro: { sessions: number; minutes: number };
  reviewDays?: ReviewDaySummary[];
}): ReviewCalendarData {
  const rawDays = input.reviewDays ?? [];
  const today = studyDate();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const startDate = subDays(today, 369);
  const map = new Map(rawDays.map((day) => [day.date, day]));
  const days = Array.from({ length: 370 }, (_, index) => {
    const date = format(addDays(startDate, index), "yyyy-MM-dd");
    return map.get(date) ?? { date, reviews: 0, averageRating: 0 };
  });
  const todayKey = format(today, "yyyy-MM-dd");
  const todayPomodoro = input.pomodoroDays.find((day) => day.date === todayKey);
  const weeklyPomodoroDays = input.pomodoroDays.filter((day) => new Date(day.date) >= weekStart);

  const activeDays = rawDays.filter((day) => day.reviews > 0);
  let longestStreak = 0;
  let currentRun = 0;

  activeDays.forEach((day, index) => {
    if (index === 0) {
      currentRun = 1;
    } else {
      const previous = activeDays[index - 1];
      currentRun =
        differenceInCalendarDays(new Date(day.date), new Date(previous.date)) === 1
          ? currentRun + 1
          : 1;
    }

    longestStreak = Math.max(longestStreak, currentRun);
  });

  let currentStreak = 0;
  for (let cursor = 0; cursor < 370; cursor += 1) {
    const date = format(subDays(today, cursor), "yyyy-MM-dd");
    const day = map.get(date);
    if (!day || day.reviews === 0) {
      break;
    }
    currentStreak += 1;
  }

  const totalReviews = rawDays.reduce((sum, day) => sum + day.reviews, 0);
  const weeklyReviews = rawDays
    .filter((day) => new Date(day.date) >= weekStart)
    .reduce((sum, day) => sum + day.reviews, 0);
  const biggestDay = rawDays.reduce((max, day) => Math.max(max, day.reviews), 0);
  const experiencePoints = rawDays.reduce(
    (sum, day) => sum + day.reviews * 12 + Math.round(day.averageRating * 3),
    0,
  );
  const level = Math.max(1, Math.floor(experiencePoints / 120) + 1);
  const nextLevelExperience = level * 120;

  return {
    totalReviews,
    longestStreak,
    currentStreak,
    experiencePoints,
    level,
    nextLevelExperience,
    weeklyQuest: {
      title: "Weekly Sprint",
      progress: weeklyReviews,
      target: input.settings.weeklyReviewTarget,
      reward: "+120 XP mindset boost",
      complete: weeklyReviews >= input.settings.weeklyReviewTarget,
    },
    badges: [
      {
        title: "First Win",
        description: "Complete your first flashcard review.",
        unlocked: totalReviews >= 1,
        progress: Math.min(totalReviews, 1),
        target: 1,
      },
      {
        title: "Focus Flame",
        description: "Build a 3-day review streak.",
        unlocked: currentStreak >= 3,
        progress: Math.min(currentStreak, 3),
        target: 3,
      },
      {
        title: "Chapter Crusher",
        description: "Review 10 cards in one day.",
        unlocked: biggestDay >= 10,
        progress: Math.min(biggestDay, 10),
        target: 10,
      },
      {
        title: "Exam Mode",
        description: "Complete 100 total reviews.",
        unlocked: totalReviews >= 100,
        progress: Math.min(totalReviews, 100),
        target: 100,
      },
    ],
    days,
    studyDays: input.studyDays,
    pomodoro: {
      todaySessions: todayPomodoro?.sessions ?? 0,
      todayMinutes: todayPomodoro?.minutes ?? 0,
      weekSessions: weeklyPomodoroDays.reduce((sum, day) => sum + day.sessions, 0),
      weekMinutes: weeklyPomodoroDays.reduce((sum, day) => sum + day.minutes, 0),
      totalSessions: input.totalPomodoro.sessions,
      totalMinutes: input.totalPomodoro.minutes,
      days: input.pomodoroDays,
      sessions: input.pomodoroSessions,
    },
  };
}

async function getReviewCalendarDataForUserWithSettings(
  userId: string,
  settings: AppSettings,
): Promise<ReviewCalendarData> {
  const today = studyDate();
  const startDate = subDays(today, 370);
  const startDateKey = format(startDate, "yyyy-MM-dd");
  const endDateKey = format(addDays(today, 14), "yyyy-MM-dd");

  const [studyDays, pomodoroSessions, totalPomodoro, reviewDays] = await Promise.all([
    timed("calendar.studyDays", () => listSupabaseStudyDays(userId, startDateKey, format(addDays(today, 365), "yyyy-MM-dd"))),
    timed("calendar.pomodoroSessions", () => listSupabasePomodoroSessions(userId, startDateKey, endDateKey)),
    timed("calendar.pomodoroTotals", () => getSupabasePomodoroTotals(userId)),
    timed("calendar.reviewHeatmap", () => listReviewDays(userId, 370)),
  ]);

  return buildReviewCalendarData({
    userId,
    settings,
    studyDays,
    pomodoroDays: summarizePomodoroDays(pomodoroSessions),
    pomodoroSessions,
    totalPomodoro,
    reviewDays,
  });
}

export async function getReviewCalendarDataForUser(userId: string): Promise<ReviewCalendarData> {
  const settings = await timed("calendar.settings", () => getSupabaseAppSettings(userId));
  return getReviewCalendarDataForUserWithSettings(userId, settings);
}

export async function getSettingsDataForUser(userId: string): Promise<AppSettings> {
  return getSupabaseAppSettings(userId);
}

export async function saveAppSettings(userId: string, input: unknown) {
  const parsed = z.union([
    z.object({ studyPlan: planSchema, dailyFocusMinutes: appSettingsSchema.shape.dailyFocusMinutes }).strict(),
    appSettingsSchema.strict(),
  ]).parse(input);
  if ("studyPlan" in parsed) {
    const today = todayInIndia();
    if (parsed.studyPlan.examDate < today) throw new Error("Choose today or a future exam date.");
    const previous = (await getSupabaseAppSettings(userId)).studyPlan;
    parsed.studyPlan.start = planStart(parsed.studyPlan, previous, today);
  }

  const settings = await updateSupabaseAppSettings(userId, parsed);
  invalidateUserDataCache(userId);
  return settings;
}

export async function saveStudyDay(userId: string, input: unknown) {
  const parsed = studyDaySchema.parse(input);
  const payload = {
    userId,
    date: parsed.date,
    expected: parsed.expected,
    tasks:
      parsed.tasks?.map((task) => ({
        id: task.id || crypto.randomUUID(),
        text: task.text,
        completed: task.completed ?? false,
        carriedFromDate: task.carriedFromDate ?? null,
        priority: task.priority ?? "normal",
      })) ?? [],
  };

  const studyDay = await upsertSupabaseStudyDay(payload);
  invalidateUserDataCache(userId);
  return studyDay;
}

export async function savePomodoroSession(userId: string, input: unknown) {
  const parsed = pomodoroSessionSchema.parse(input);
  if (parsed.owner && parsed.owner !== userId) throw new Error("Sign back into the original account.");
  const payload = {
    sessionId: parsed.sessionId,
    task: parsed.task,
    completedAt: parsed.completedAt,
    userId,
    intention: parsed.intention ?? null,
    subject: resolveFocusSubject({ selected: parsed.subject, intention: parsed.intention, hasTask: Boolean(parsed.task) }),
    focusMinutes: parsed.focusMinutes,
    breakMinutes: parsed.breakMinutes,
  };

  await insertSupabasePomodoroSession(payload);
  invalidateUserDataCache(userId);

  return { ok: true };
}

function buildCourseTrackData(
  baseSubjects: CourseSubjectRecord[],
  topicInsights: DashboardData["topicInsights"],
  cards: StudyCardRecord[],
): CourseTrackData {
  const subjects = baseSubjects.map((subject) => ({
    ...subject,
    chapters: subject.chapters.map((chapter) => {
      const completedSteps = chapterStepCompletion(chapter);
      const progressScore = (completedSteps / 4) * 100;
      const difficultyWeight =
        chapter.difficulty === "difficult" ? 18 : chapter.difficulty === "medium" ? 9 : 0;
      const chapterTerms = new Set(normalizeTerms(`${subject.name} ${chapter.title}`));
      const relatedTopicFrequency = topicInsights.reduce((total, topic) => {
        const topicTerms = normalizeTerms(topic.topic);
        const matches = topicTerms.filter((term) => chapterTerms.has(term)).length;
        return matches > 0 ? total + topic.frequency * Math.min(2, matches) : total;
      }, 0);
      const relatedCards = cards.filter((card) => {
        const text = `${card.deckTitle} ${card.subjectName ?? ""} ${card.chapterTitle ?? ""} ${card.topic} ${card.prompt}`.toLowerCase();
        return normalizeTerms(`${subject.name} ${chapter.title}`).some((term) => text.includes(term));
      });
      const weakCardPenalty = relatedCards.reduce((penalty, card) => {
        if (card.reps === 0) return penalty + 4;
        if (card.lapses >= 2 || card.difficulty >= 7) return penalty + 7;
        return penalty;
      }, 0);
      const highYieldScore = clampScore(relatedTopicFrequency * 12 + difficultyWeight);
      const masteryScore = clampScore(progressScore - difficultyWeight * 0.45 - weakCardPenalty);
      const priorityLabel: "High yield" | "Build mastery" | "Maintain" =
        highYieldScore >= 65 && masteryScore < 75
          ? "High yield"
          : masteryScore < 55
            ? "Build mastery"
            : "Maintain";
      const priorityReason =
        priorityLabel === "High yield"
          ? "Frequently appears in exam signals and still needs revision depth."
          : priorityLabel === "Build mastery"
            ? "Progress or flashcard confidence is still low."
            : "Progress is stable; keep it warm with spaced revision.";

      return {
        ...chapter,
        masteryScore,
        highYieldScore,
        priorityLabel,
        priorityReason,
      };
    }),
  }));
  const chapters = subjects.flatMap((subject) => subject.chapters);
  const completedSteps = chapters.reduce(
    (total, chapter) =>
      total +
      Number(chapter.lectureDone) +
      Number(chapter.revision1Done) +
      Number(chapter.revision2Done) +
      Number(chapter.revision3Done),
    0,
  );
  const lectureSteps = chapters.length;
  const completedLectureSteps = chapters.filter((chapter) => chapter.lectureDone).length;
  const revisionSteps = chapters.length * 3;
  const completedRevisionSteps = chapters.reduce(
    (total, chapter) =>
      total +
      Number(chapter.revision1Done) +
      Number(chapter.revision2Done) +
      Number(chapter.revision3Done),
    0,
  );
  const totalSteps = chapters.length * 4;

  return {
    subjects,
    stats: {
      subjects: subjects.length,
      chapters: chapters.length,
      completedSteps,
      totalSteps,
      completionPercent: totalSteps ? Math.round((completedSteps / totalSteps) * 100) : 0,
      lecturePercent: lectureSteps
        ? Math.round((completedLectureSteps / lectureSteps) * 100)
        : 0,
      revisionPercent: revisionSteps
        ? Math.round((completedRevisionSteps / revisionSteps) * 100)
        : 0,
    },
  };
}

export async function getCourseTrackDataForUser(
  userId: string,
  options: { includeCardScoring?: boolean; includeStudyTime?: boolean } = {},
): Promise<CourseTrackData> {
  const [subjects, paperInsightRows, cards] = await Promise.all([
    timed("courseTrack.subjects", () => listSupabaseCourseSubjects(userId)),
    timed("courseTrack.paperInsights", () => listSupabaseAnalysesByKindForUser<PaperInsightsAnalysis>("paper-insights", userId)),
    options.includeCardScoring === false
      ? Promise.resolve([])
      : timed("courseTrack.allCards", () => listStudyCards(userId)),
  ]);

  const data = buildCourseTrackData(
    subjects,
    aggregateTopicInsights(paperInsightRows.map((entry) => entry.payload)),
    cards,
  );
  return options.includeStudyTime ? withStudyTime(userId, data) : data;
}

/** Adds focus time per paper. Study time is extra: a failed read leaves the tracker as it was. */
async function withStudyTime(userId: string, data: CourseTrackData): Promise<CourseTrackData> {
  try {
    const time = await timed("courseTrack.studyTime", () =>
      getSupabaseStudyTimeByPaper(userId, data.subjects.map((subject) => subject.name)),
    );
    // The headline counts what the rows below show: time on papers that are tracked here.
    const keys = new Set(data.subjects.map((subject) => studySubjectKey(subject.name)));
    let studiedMinutes = 0;
    let studiedWeekMinutes = 0;
    for (const key of keys) {
      studiedMinutes += time.byPaper.get(key)?.totalMinutes ?? 0;
      studiedWeekMinutes += time.byPaper.get(key)?.weekMinutes ?? 0;
    }
    return {
      subjects: data.subjects.map((subject) => {
        const entry = time.byPaper.get(studySubjectKey(subject.name));
        return { ...subject, studiedMinutes: entry?.totalMinutes ?? 0, studiedWeekMinutes: entry?.weekMinutes ?? 0 };
      }),
      stats: { ...data.stats, studiedMinutes, studiedWeekMinutes },
    };
  } catch (error) {
    console.error("Course Track study time failed", error);
    return data;
  }
}

export function getCourseSubjectsForUser(userId: string): Promise<CourseSubjectRecord[]> {
  return timed("courseTrack.subjectsOnly", () => listSupabaseCourseSubjects(userId));
}

function getSmartRevisionQueue(input: {
  dashboard: DashboardData;
  calendar: ReviewCalendarData;
  courseTrack: CourseTrackData;
  settings: AppSettings;
}): RevisionQueueItem[] {
  const queue: RevisionQueueItem[] = [];
  const todayKey = format(new Date(), "yyyy-MM-dd");
  const today = input.calendar.studyDays.find((day) => day.date === todayKey);
  const openImportantTasks =
    today?.tasks.filter((task) => !task.completed && (task.priority === "important" || task.carriedFromDate)) ?? [];
  const openNormalTasks = today?.tasks.filter((task) => !task.completed && task.priority === "normal" && !task.carriedFromDate) ?? [];

  if (input.dashboard.stats.dueCards > 0) {
    queue.push({
      id: "due-cards",
      title: "Clear due flashcards",
      detail: `${input.dashboard.stats.dueCards} cards are waiting. Start here before creating more cards.`,
      action: "Review cards",
      href: "/study/flashcards",
      priority: input.dashboard.stats.dueCards >= input.settings.weeklyReviewTarget / 2 ? "urgent" : "high",
      metric: `${input.dashboard.stats.dueCards} due`,
    });
  }

  openImportantTasks.slice(0, 2).forEach((task) => {
    queue.push({
      id: `task-${task.id}`,
      title: task.carriedFromDate ? "Finish carried-forward task" : "Finish priority task",
      detail: task.text,
      action: "Open calendar",
      href: "/calendar",
      priority: "urgent",
      metric: task.carriedFromDate ? "Carry-forward" : "Important",
    });
  });

  const weakChapters = input.courseTrack.subjects
    .flatMap((subject) =>
      subject.chapters.map((chapter) => ({
        subject: subject.name,
        chapter,
      })),
    )
    .filter(({ chapter }) => chapter.priorityLabel !== "Maintain")
    .sort((a, b) => {
      const aScore = (100 - a.chapter.masteryScore) + a.chapter.highYieldScore;
      const bScore = (100 - b.chapter.masteryScore) + b.chapter.highYieldScore;
      return bScore - aScore;
    })
    .slice(0, 3);

  weakChapters.forEach(({ subject, chapter }) => {
    queue.push({
      id: `chapter-${chapter.id}`,
      title: `${chapter.priorityLabel}: ${chapter.title}`,
      detail: `${subject} · ${chapter.priorityReason}`,
      action: "Track chapter",
      href: "/course-track",
      priority: chapter.priorityLabel === "High yield" ? "high" : "normal",
      metric: `${chapter.masteryScore}% mastery`,
    });
  });

  if (input.calendar.pomodoro.todayMinutes < input.settings.dailyFocusMinutes) {
    const remaining = input.settings.dailyFocusMinutes - input.calendar.pomodoro.todayMinutes;
    queue.push({
      id: "focus-target",
      title: "Protect one more focus block",
      detail: `${remaining} focus minutes left against today's personal target.`,
      action: "Start Pomodoro",
      href: "/study/focus",
      priority: remaining >= 45 ? "high" : "normal",
      metric: `${remaining}m left`,
    });
  }

  openNormalTasks.slice(0, 1).forEach((task) => {
    queue.push({
      id: `normal-task-${task.id}`,
      title: "Complete planned task",
      detail: task.text,
      action: "Open calendar",
      href: "/calendar",
      priority: "normal",
      metric: "Today",
    });
  });

  return queue.slice(0, 6);
}

export async function getOverviewDataForUser(userId: string): Promise<AppOverviewData> {
  const settings = await timed("page.home.settings", () => getSettingsDataForUser(userId));
  const [dashboard, calendar, courseTrack] = await Promise.all([
    timed("page.home.dashboard", () => getDashboardDataForUser(userId)),
    timed("page.home.calendar", () => getReviewCalendarDataForUserWithSettings(userId, settings)),
    timed("page.home.courseTrack", () => getCourseTrackDataForUser(userId, { includeCardScoring: false })),
  ]);

  return {
    dashboard,
    calendar,
    courseTrack,
    settings,
    revisionQueue: getSmartRevisionQueue({ dashboard, calendar, courseTrack, settings }),
  };
}

export async function getAnalysisPageDataForUser(userId: string): Promise<AppOverviewData> {
  const settings = await timed("page.analysis.settings", () => getSettingsDataForUser(userId));
  const [materials, dueCards, cardCounts, calendar, courseTrack] = await Promise.all([
    timed("page.analysis.materials", () => listSupabaseMaterials(userId)),
    timed("page.analysis.dueCards", () => listDueStudyCards(userId, 24)),
    timed("page.analysis.cardCounts", () => getStudyCardCounts(userId)),
    timed("page.analysis.calendar", () => getReviewCalendarDataForUserWithSettings(userId, settings)),
    timed("page.analysis.courseTrack", () => getCourseTrackDataForUser(userId, { includeCardScoring: false })),
  ]);
  const dashboard: DashboardData = {
    stats: {
      textbooks: materials.filter((material) => material.category === "textbook").length,
      papers: materials.filter((material) => material.category === "past-paper").length,
      questionBanks: materials.filter((material) => material.category === "question-bank").length,
      totalCards: cardCounts.totalCards,
      dueCards: cardCounts.dueToday,
    },
    llm: getLlmStatus(),
    materials,
    studyGuides: [],
    topicInsights: [],
    dueCards,
  };

  return {
    dashboard,
    calendar,
    courseTrack,
    settings,
    revisionQueue: getSmartRevisionQueue({ dashboard, calendar, courseTrack, settings }),
  };
}

export function getCachedOverviewDataForUser(userId: string): Promise<AppOverviewData> {
  return cachedUserData(userId, "overview", () => getOverviewDataForUser(userId));
}

export function getCachedAnalysisPageDataForUser(userId: string): Promise<AppOverviewData> {
  return cachedUserData(userId, "analysis", () => getAnalysisPageDataForUser(userId));
}

export function getCachedDashboardDataForUser(userId: string): Promise<DashboardData> {
  return cachedUserData(userId, "dashboard", () => getDashboardDataForUser(userId));
}

export function getCachedReviewCalendarDataForUser(userId: string): Promise<ReviewCalendarData> {
  return cachedUserData(userId, "calendar", () => getReviewCalendarDataForUser(userId));
}

export function getCachedLibraryPageDataForUser(userId: string): Promise<LibraryPageData> {
  return cachedUserData(userId, "library", () => getLibraryPageDataForUser(userId));
}

export function getCachedFlashcardsPageDataForUser(userId: string): Promise<FlashcardsPageData> {
  // Not cached: with the full CA Final deck this payload is several MB, above the data cache's
  // 2 MB item limit, so a cached copy never refreshes and an old empty deck keeps being served.
  return getFlashcardsPageDataForUser(userId);
}

export function getCachedNotesPageDataForUser(userId: string): Promise<NotesPageData> {
  return cachedUserData(userId, "notes", () => getNotesPageDataForUser(userId));
}

export function getCachedSummariesPageDataForUser(userId: string): Promise<SummariesPageData> {
  return cachedUserData(userId, "summaries", () => getSummariesPageDataForUser(userId));
}

export function getCachedCourseTrackPageDataForUser(userId: string): Promise<CourseTrackPageData> {
  return cachedUserData(userId, "course-track", () => getCourseTrackPageDataForUser(userId));
}

export function getCachedSettingsDataForUser(userId: string): Promise<AppSettings> {
  return cachedUserData(userId, "settings", () => getSettingsDataForUser(userId));
}

export async function getLibraryPageDataForUser(userId: string): Promise<LibraryPageData> {
  const [dashboard, folders] = await Promise.all([
    timed("page.library.dashboard", () => getDashboardDataForUser(userId)),
    timed("page.library.folders", () => listSupabaseFolders(userId)),
  ]);

  return {
    llm: dashboard.llm,
    stats: dashboard.stats,
    materials: dashboard.materials,
    folders,
    topicInsights: dashboard.topicInsights,
  };
}

export async function getFlashcardsPageDataForUser(userId: string): Promise<FlashcardsPageData> {
  const [dueCards, cardCounts, allCards, materials, calendar, pastPaperCardIds] = await Promise.all([
    timed("page.flashcards.dueCards", () => listDueStudyCards(userId, 200)),
    timed("page.flashcards.cardCounts", () => getStudyCardCounts(userId)),
    timed("page.flashcards.allCards", () => listStudyCards(userId)),
    timed("page.flashcards.materials", () => listSupabaseMaterials(userId)),
    timed("page.flashcards.calendar", () => getReviewCalendarDataForUser(userId)),
    timed("page.flashcards.pastPaperCards", () => listPastPaperCardIds()),
  ]);

  return {
    dueCards,
    counts: {
      dueReviews: cardCounts.dueReviews,
      newAvailable: cardCounts.newAvailable,
      newPerDay: cardCounts.newPerDay,
    },
    allCards,
    pastPaperCardIds,
    materials,
    calendar,
  };
}

export async function getNotesPageDataForUser(userId: string): Promise<NotesPageData> {
  const [materials, folders, lectureNotes] = await Promise.all([
    timed("page.notes.materials", () => listSupabaseMaterials(userId)),
    timed("page.notes.folders", () => listSupabaseFolders(userId)),
    timed("page.notes.lectureNotes", () => listSupabaseLectureNotes(userId)),
  ]);
  const guides = await timed("page.notes.guides", () => buildGuidesForUser(userId, materials));

  return {
    llm: getLlmStatus(),
    guides: guides.filter((guide) => guide.notes),
    lectureNotes,
    folders,
    materials,
  };
}

export async function getSummariesPageDataForUser(userId: string): Promise<SummariesPageData> {
  const materials = await timed("page.summaries.materials", () => listSupabaseMaterials(userId));
  const guides = await timed("page.summaries.guides", () => buildGuidesForUser(userId, materials));

  return {
    llm: getLlmStatus(),
    guides: guides.filter((guide) => guide.summary),
  };
}

export async function getCourseTrackPageDataForUser(userId: string): Promise<CourseTrackPageData> {
  return {
    courseTrack: await timed("page.courseTrack.data", () =>
      getCourseTrackDataForUser(userId, { includeStudyTime: true }),
    ),
  };
}

/** True when this call created the account's first subjects. Does not touch caches: it runs during render. */
export function ensureCourseTrackSeeded(userId: string) {
  return timed("courseTrack.ensureSeeded", () => ensureSupabaseCourseTrackSeeded(userId));
}

/** Explicit seed from the empty state. Call from a route handler: it invalidates the cache. */
export async function seedCourseTrackFromCatalog(userId: string) {
  const result = await seedSupabaseCourseTrack(userId);
  invalidateUserDataCache(userId);
  return result;
}

export async function createCourseSubject(userId: string, input: { name: string }) {
  const parsed = courseSubjectSchema.parse(input);
  const subject = await insertSupabaseCourseSubject(userId, parsed.name);
  invalidateUserDataCache(userId);
  return subject;
}

export async function createCourseChapter(userId: string, input: { subjectId: string; title: string }) {
  const parsed = courseChapterSchema.parse(input);
  const chapter = await insertSupabaseCourseChapter(userId, parsed);
  invalidateUserDataCache(userId);
  return chapter;
}

export async function saveCourseChapterProgress(userId: string, input: {
  id: string;
  difficulty?: (typeof chapterDifficulties)[number];
  lectureDone?: boolean;
  revision1Done?: boolean;
  revision2Done?: boolean;
  revision3Done?: boolean;
}) {
  const parsed = courseChapterProgressSchema.parse(input);
  await updateSupabaseCourseChapterProgress(userId, parsed);
  invalidateUserDataCache(userId);
}

export async function removeCourseChapter(userId: string, id: string) {
  if (!id.trim()) {
    throw new Error("Choose a valid chapter to delete.");
  }

  await deleteSupabaseCourseChapter(id, userId);
  invalidateUserDataCache(userId);
}

export async function removeCourseChapters(userId: string, ids: string[]) {
  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));

  if (uniqueIds.length === 0) {
    throw new Error("Select at least one chapter to delete.");
  }

  await deleteSupabaseCourseChapters(uniqueIds, userId);
  invalidateUserDataCache(userId);
}

export async function removeCourseSubject(userId: string, id: string) {
  if (!id.trim()) {
    throw new Error("Choose a valid subject to delete.");
  }

  await deleteSupabaseCourseSubject(id, userId);
  invalidateUserDataCache(userId);
}

async function personalCardMaterialId(userId: string, materialId?: string) {
  if (!materialId) {
    return null;
  }

  const material = await getMaterialForUser(userId, materialId);

  if (!material) {
    throw new Error("Choose a material from your own workspace.");
  }

  return material.id;
}

export async function createManualFlashcard(userId: string, input: FlashcardDraft & { materialId?: string }) {
  const parsed = manualCardSchema.parse(input);

  await createPersonalCards(userId, [{
    materialId: await personalCardMaterialId(userId, parsed.materialId),
    topic: parsed.topic,
    prompt: parsed.prompt,
    answer: parsed.answer,
    sourceExcerpt: parsed.sourceExcerpt,
    rank: parsed.rank ?? "N",
  }]);
  invalidateUserDataCache(userId);
}

export async function editFlashcard(userId: string, input: FlashcardDraft & { id: string; materialId?: string }) {
  const parsed = manualCardSchema.parse(input);

  await updatePersonalCard(userId, input.id, {
    materialId: await personalCardMaterialId(userId, parsed.materialId),
    topic: parsed.topic,
    prompt: parsed.prompt,
    answer: parsed.answer,
    sourceExcerpt: parsed.sourceExcerpt,
    rank: parsed.rank,
  });
  invalidateUserDataCache(userId);
}

export async function moveFlashcardRank(userId: string, input: { id: string; rank: CardRank }) {
  await setCardRank(userId, input.id, input.rank);
  invalidateUserDataCache(userId);
}

export async function removeFlashcard(userId: string, id: string) {
  await deletePersonalCard(userId, id);
  invalidateUserDataCache(userId);
}

/** Clears the student's own cards. Official decks are not affected. */
export async function clearFlashcardLibrary(userId: string) {
  await deleteAllPersonalCards(userId);
  invalidateUserDataCache(userId);
}

export async function importFlashcards(userId: string, cards: Array<FlashcardDraft & { materialId?: string }>) {
  const materialIds = new Map<string, string | null>();
  const parsedCards = [];

  for (const card of cards) {
    const parsed = manualCardSchema.parse(card);
    const key = parsed.materialId ?? "";

    if (!materialIds.has(key)) {
      materialIds.set(key, await personalCardMaterialId(userId, parsed.materialId));
    }

    parsedCards.push({
      materialId: materialIds.get(key) ?? null,
      topic: parsed.topic,
      prompt: parsed.prompt,
      answer: parsed.answer,
      sourceExcerpt: parsed.sourceExcerpt,
      rank: parsed.rank ?? ("N" as CardRank),
    });
  }

  const count = await createPersonalCards(userId, parsedCards);
  invalidateUserDataCache(userId);

  return count;
}

export async function regenerateNotesForMaterial(userId: string, materialId: string, provider?: LlmProvider | null) {
  const material = await getMaterialForUser(userId, materialId);

  if (!material) {
    throw new Error("I couldn't find that textbook.");
  }

  let summary: SummaryAnalysis = {
    bullets: summarizeText(material.content, 5),
  };
  let notes: NotesAnalysis = {
    sections: buildNotes(material.content, 6),
  };

  if (hasAnyLlmProvider()) {
    const generated = await generateNotesWithLLM({
      title: material.title,
      subject: material.subject,
      category: material.category,
      content: material.content,
      provider,
    });

    summary = generated.summary;
    notes = generated.notes;
  }

  const notebookPayload = { html: buildNotebookHtml({ title: material.title, summary, notes }) };

  await mirrorMaterialToSupabase(userId, material);
  await Promise.all([
    mirrorAnalysisToSupabase(userId, material.id, "summary", `${material.title} summary`, summary),
    mirrorAnalysisToSupabase(userId, material.id, "notes", `${material.title} notes`, notes),
    mirrorAnalysisToSupabase(userId, material.id, "notebook-html", `${material.title} notebook`, notebookPayload),
  ]);
  invalidateUserDataCache(userId);

  return notes.sections.length;
}

export async function saveNotebookHtml(userId: string, input: { materialId: string; html: string }) {
  const material = await getMaterialForUser(userId, input.materialId);

  if (!material) {
    throw new Error("I couldn't find that notebook.");
  }

  await mirrorMaterialToSupabase(userId, material);
  await mirrorAnalysisToSupabase(userId, input.materialId, "notebook-html", `${material.title} notebook`, {
    html: input.html,
  });
  invalidateUserDataCache(userId);
}

export async function removeNotebookNotes(userId: string, materialId: string) {
  const material = await getMaterialForUser(userId, materialId);

  if (!material) {
    throw new Error("I couldn't find that notebook.");
  }

  await deleteSupabaseAnalysesForMaterial(materialId, ["summary", "notes", "notebook-html", "paper-topics"], userId);
  invalidateUserDataCache(userId);
}

export async function removeMaterial(userId: string, materialId: string) {
  await deleteSupabaseMaterial(materialId, userId);
  invalidateUserDataCache(userId);
}

export async function createLectureNote(input: {
  userId: string;
  title: string;
  folderId?: string;
  folderName?: string;
  materialId?: string;
  driveUrl?: string;
  noteText?: string;
  file: File | null;
}) {
  const parsed = lectureNoteSchema.parse(input);
  let folderId = parsed.folderId?.trim() || null;
  const materialId = parsed.materialId?.trim() || null;
  const driveUrl = parsed.driveUrl?.trim() || null;

  const folder =
    parsed.folderName && parsed.folderName.trim()
      ? await getOrCreateSupabaseFolder(input.userId, parsed.folderName)
      : null;
  folderId = folder?.id ?? folderId;

  if (folderId && !(await hasSupabaseFolder(input.userId, folderId))) {
    throw new Error("Choose a folder from your own workspace.");
  }

  if (materialId) {
    const material = await getMaterialForUser(input.userId, materialId);

    if (!material) {
      throw new Error("Choose a material from your own workspace.");
    }
  }

  let fileName: string | null = null;
  let mimeType: string | null = null;
  let localPath: string | null = null;

  if (input.file) {
    const bytes = Buffer.from(await input.file.arrayBuffer());
    const stored = await storeObject({
      userId: input.userId,
      area: "lecture-notes",
      fileName: input.file.name,
      bytes,
      contentType: input.file.type || null,
    });
    fileName = input.file.name;
    mimeType = input.file.type || null;
    localPath = stored.reference;
  }

  const preview =
    parsed.noteText?.trim() ||
    (driveUrl ? "Google Drive lecture note linked for revision." : "") ||
    (fileName ? `Uploaded lecture note: ${fileName}` : "");

  if (!preview) {
    throw new Error("Add a note file, Drive link, or short note text.");
  }

  const notePreview = createPreview(preview);
  await insertSupabaseLectureNote({
    userId: input.userId,
    title: parsed.title,
    folderId,
    materialId,
    driveUrl,
    fileName,
    mimeType,
    localPath,
    preview: notePreview,
  });
  invalidateUserDataCache(input.userId);
}

export async function removeLectureNote(userId: string, id: string) {
  const note = await deleteSupabaseLectureNote(id, userId);

  if (!note) {
    throw new Error("I couldn't find that lecture note.");
  }

  await deleteStoredObject(note.localPath, userId);
  invalidateUserDataCache(userId);
}

export async function reviewCard(userId: string, input: { cardId: string; rating: number; durationMs?: number }) {
  const parsed = reviewSchema.parse(input);
  const card = await reviewStudyCard(userId, parsed);
  invalidateUserDataCache(userId);
  return card;
}
