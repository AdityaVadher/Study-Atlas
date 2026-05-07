import "server-only";

import { addDays, differenceInCalendarDays, format, startOfWeek, subDays } from "date-fns";
import { z } from "zod";

import {
  aggregateTopicInsights,
  buildNotes,
  buildPaperInsights,
  buildPaperInsightsFromTopics,
  createPreview,
  generateFlashcards,
  summarizeText,
  wordCount,
} from "@/lib/analysis";
import {
  countCards,
  countDueCards,
  deleteAnalysesForMaterial,
  deleteAllCards,
  deleteCard,
  deleteCourseChapter,
  deleteCourseChapters,
  deleteCourseSubject,
  deleteLectureNote,
  deleteMaterial,
  getAppSettings,
  getMaterialDetailById,
  getMaterialById,
  getCardById,
  getLectureNoteById,
  getPomodoroTotals,
  getOrCreateCustomMaterial,
  getOrCreateFolder,
  insertCourseChapter,
  insertCourseSubject,
  insertManualCard,
  insertCards,
  insertLectureNote,
  insertMaterial,
  insertPomodoroSession,
  insertReviewLog,
  listAllCards,
  listAnalysesByKindForUser as listAnalysesByKind,
  listCourseSubjects,
  listDueCards,
  listFolders,
  listLectureNotes,
  listMaterialDetails,
  listMaterials,
  listPomodoroDaySummaries,
  listPomodoroSessions,
  listReviewHeatmapDays,
  listStudyDays,
  replaceCardsForMaterial,
  upsertStudyDay,
  updateCard,
  updateAppSettings,
  updateCardRank,
  updateCardSchedule,
  updateCourseChapterProgress,
  upsertAnalysis,
} from "@/lib/db";
import { extractTextFromSubmission } from "@/lib/extract";
import { generateFlashcardsWithLLM, generateNotesWithLLM } from "@/lib/llm-study";
import {
  deleteSupabaseCourseChapter,
  deleteSupabaseCourseChapters,
  deleteSupabaseCourseSubject,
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
  listSupabaseMaterials,
} from "@/lib/supabase-materials";
import {
  deleteAllSupabaseCards,
  deleteSupabaseAnalysesForMaterial,
  deleteSupabaseCard,
  getSupabaseCardById,
  insertSupabaseCards,
  insertSupabaseManualCard,
  insertSupabaseReviewLog,
  listSupabaseAllCards,
  listSupabaseAnalysesByKindForUser,
  listSupabaseDueCards,
  listSupabaseReviewHeatmapDays,
  replaceSupabaseCardsForMaterial,
  updateSupabaseCard,
  updateSupabaseCardRank,
  updateSupabaseCardSchedule,
  upsertSupabaseAnalysis,
} from "@/lib/supabase-study-artifacts";
import {
  getSupabaseAppSettings,
  getSupabasePomodoroTotals,
  insertSupabasePomodoroSession,
  listSupabasePomodoroDaySummaries,
  listSupabasePomodoroSessions,
  listSupabaseStudyDays,
  updateSupabaseAppSettings,
  upsertSupabaseStudyDay,
} from "@/lib/supabase-productivity";
import { getLlmStatus, hasAnyLlmProvider } from "@/lib/llm-providers";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { buildNotebookHtml } from "@/lib/notebook";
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
  type DashboardData,
  type FlashcardDraft,
  type FlashcardsPageData,
  type LibraryPageData,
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
  type StudyDayRecord,
  type SummaryAnalysis,
  type SummariesPageData,
} from "@/lib/types";

type ReviewDaySummary = {
  date: string;
  reviews: number;
  averageRating: number;
};

const createMaterialSchema = z.object({
  title: z.string().trim().min(2, "Give this upload a short title."),
  subject: z.string().trim().optional(),
  category: z.enum(materialCategories),
  pastedText: z.string().optional(),
  folderId: z.string().trim().optional(),
  folderName: z.string().trim().optional(),
});

const reviewSchema = z.object({
  cardId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
});

const studyDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid calendar date."),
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
  intention: z.string().trim().max(500).optional(),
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

function warnCourseTrackFallback(operation: string, error: unknown) {
  console.warn(
    `[Study Atlas] Supabase course-track ${operation} fell back to SQLite:`,
    error instanceof Error ? error.message : error,
  );
}

function warnProductivityFallback(operation: string, error: unknown) {
  console.warn(
    `[Study Atlas] Supabase productivity ${operation} fell back to SQLite:`,
    error instanceof Error ? error.message : error,
  );
}

function warnMaterialsFallback(operation: string, error: unknown) {
  console.warn(
    `[Study Atlas] Supabase materials ${operation} fell back to SQLite:`,
    error instanceof Error ? error.message : error,
  );
}

function warnStudyArtifactsFallback(operation: string, error: unknown) {
  console.warn(
    `[Study Atlas] Supabase study artifacts ${operation} fell back to SQLite:`,
    error instanceof Error ? error.message : error,
  );
}

async function mirrorAnalysisToSupabase(userId: string, materialId: string, kind: string, title: string, payload: unknown) {
  try {
    await upsertSupabaseAnalysis({ userId, materialId, kind, title, payload });
  } catch (error) {
    warnStudyArtifactsFallback(`mirror analysis ${kind}`, error);
  }
}

async function mirrorLectureNoteToSupabase(input: {
  userId: string;
  title: string;
  folderId: string | null;
  materialId: string | null;
  driveUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  localPath: string | null;
  preview: string;
}) {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  const { error } = await supabase.from("lecture_notes").insert({
    id: crypto.randomUUID(),
    user_id: input.userId,
    title: input.title,
    folder_id: input.folderId,
    material_id: input.materialId,
    drive_url: input.driveUrl,
    file_name: input.fileName,
    mime_type: input.mimeType,
    local_path: input.localPath,
    preview: input.preview,
    created_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(error.message);
  }
}

async function mirrorMaterialToSupabase(userId: string, material: MaterialDetail | MaterialRecord) {
  try {
    const content = "content" in material ? material.content : getMaterialDetailById(material.id, userId)?.content ?? material.preview;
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
  } catch (error) {
    warnMaterialsFallback("mirror material", error);
  }
}

async function getMaterialForUser(userId: string, materialId: string): Promise<MaterialDetail | null> {
  try {
    const material = await getSupabaseMaterialDetailById(materialId, userId);
    if (material) {
      return material;
    }
  } catch (error) {
    warnMaterialsFallback("read material detail", error);
  }

  return getMaterialDetailById(materialId, userId);
}

async function buildGuidesForUser(userId: string, materials: MaterialRecord[]) {
  try {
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
  } catch (error) {
    warnStudyArtifactsFallback("read guides", error);
    return buildGuides(userId, materials);
  }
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
  lectureDone: z.boolean(),
  revision1Done: z.boolean(),
  revision2Done: z.boolean(),
  revision3Done: z.boolean(),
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
  const materials = listMaterialDetails(userId);
  const textbooks = materials.filter((material) => material.category === "textbook");
  const papers = materials.filter((material) => isPaperCategory(material.category));
  const paperTopics = new Map(
    listAnalysesByKind<PaperTopicsAnalysis>("paper-topics", userId).map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );

  papers.forEach((paper) => {
    const rawTopics = paperTopics.get(paper.id);
    const insights =
      rawTopics && rawTopics.topics.length > 0
        ? buildPaperInsightsFromTopics(rawTopics.topics, textbooks)
        : buildPaperInsights(paper, textbooks);
    upsertAnalysis(paper.id, "paper-insights", `${paper.title} topic map`, insights);
  });
}

function nextReviewSchedule(input: {
  dueAt: string;
  intervalDays: number;
  ease: number;
  repetitions: number;
  rating: number;
}) {
  const now = new Date();

  if (input.rating <= 2) {
    return {
      dueAt: addDays(now, 1).toISOString(),
      intervalDays: 1,
      ease: Math.max(1.3, input.ease - 0.2),
      repetitions: 0,
    };
  }

  const repetitions = input.repetitions + 1;
  let intervalDays = 1;

  if (repetitions === 1) {
    intervalDays = 1;
  } else if (repetitions === 2) {
    intervalDays = 3;
  } else {
    const multiplier =
      input.rating === 3 ? Math.max(1.3, input.ease - 0.25) : input.ease + (input.rating === 5 ? 0.2 : 0);
    intervalDays = Math.max(4, Math.round(input.intervalDays * multiplier));
  }

  const easeAdjustment =
    0.1 - (5 - input.rating) * (0.08 + (5 - input.rating) * 0.02);

  return {
    dueAt: addDays(now, intervalDays).toISOString(),
    intervalDays,
    ease: Math.max(1.3, input.ease + easeAdjustment),
    repetitions,
  };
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

  try {
    const folder =
      parsed.folderName && parsed.folderName.trim()
        ? await getOrCreateSupabaseFolder(input.userId, parsed.folderName)
        : null;
    folderId = folder?.id ?? folderId;

    if (folderId && !(await hasSupabaseFolder(input.userId, folderId))) {
      throw new Error("Choose a folder from your own workspace.");
    }
  } catch (error) {
    warnMaterialsFallback("resolve folder", error);
    const folder =
      parsed.folderName && parsed.folderName.trim()
        ? getOrCreateFolder(input.userId, parsed.folderName)
        : null;
    folderId = folder?.id ?? folderId;

    if (folderId && !listFolders(input.userId).some((candidate) => candidate.id === folderId)) {
      throw new Error("Choose a folder from your own workspace.");
    }
  }

  const material = insertMaterial({
    userId: input.userId,
    title: parsed.title,
    subject: parsed.subject?.trim() || null,
    category: parsed.category,
    folderId,
    fileName: extracted.fileName,
    mimeType: extracted.mimeType,
    filePath: extracted.filePath,
    preview: createPreview(extracted.content),
    content: extracted.content,
    wordCount: wordCount(extracted.content),
  });

  if (!material) {
    throw new Error("The material was created, but I could not read it back from storage.");
  }

  try {
    await insertSupabaseMaterial({
      id: material.id,
      userId: input.userId,
      title: material.title,
      subject: material.subject,
      category: material.category,
      folderId: material.folderId,
      fileName: material.fileName,
      mimeType: material.mimeType,
      filePath: material.filePath,
      preview: material.preview,
      content: extracted.content,
      wordCount: material.wordCount,
      createdAt: material.createdAt,
    });
  } catch (error) {
    warnMaterialsFallback("mirror material", error);
  }

  const summary: SummaryAnalysis = {
    bullets: summarizeText(extracted.content, 5),
  };
  const notes: NotesAnalysis = {
    sections: buildNotes(extracted.content, 4),
  };
  const flashcards = generateFlashcards(extracted.content, 12);

  const notebookPayload = { html: buildNotebookHtml({ title: material.title, summary, notes }) };

  upsertAnalysis(material.id, "summary", `${material.title} summary`, summary);
  upsertAnalysis(material.id, "notes", `${material.title} notes`, notes);
  upsertAnalysis(material.id, "notebook-html", `${material.title} notebook`, notebookPayload);
  replaceCardsForMaterial(material.id, flashcards, "human");

  await Promise.all([
    mirrorAnalysisToSupabase(input.userId, material.id, "summary", `${material.title} summary`, summary),
    mirrorAnalysisToSupabase(input.userId, material.id, "notes", `${material.title} notes`, notes),
    mirrorAnalysisToSupabase(input.userId, material.id, "notebook-html", `${material.title} notebook`, notebookPayload),
    replaceSupabaseCardsForMaterial(material.id, input.userId, flashcards, "human").catch((error) => {
      warnStudyArtifactsFallback("mirror flashcards", error);
    }),
  ]);

  await refreshPaperInsights(input.userId);

  return material;
}

export function getDashboardData(userId: string): DashboardData {
  const materials = listMaterials(userId);
  const summaries = new Map(
    listAnalysesByKind<SummaryAnalysis>("summary", userId).map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notes = new Map(
    listAnalysesByKind<NotesAnalysis>("notes", userId).map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notebookHtml = new Map(
    listAnalysesByKind<{ html: string }>("notebook-html", userId).map((entry) => [
      entry.materialId,
      entry.payload.html,
    ]),
  );
  const paperInsights = listAnalysesByKind<PaperInsightsAnalysis>("paper-insights", userId).map(
    (entry) => entry.payload,
  );

  return {
    stats: {
      textbooks: materials.filter((material) => material.category === "textbook").length,
      papers: materials.filter((material) => material.category === "past-paper").length,
      questionBanks: materials.filter((material) => material.category === "question-bank").length,
      totalCards: countCards(userId),
      dueCards: countDueCards(userId),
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
    dueCards: listDueCards(userId, 8),
  };
}

function buildGuides(userId: string, materials: ReturnType<typeof listMaterials>) {
  const summaries = new Map(
    listAnalysesByKind<SummaryAnalysis>("summary", userId).map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notes = new Map(
    listAnalysesByKind<NotesAnalysis>("notes", userId).map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notebookHtml = new Map(
    listAnalysesByKind<{ html: string }>("notebook-html", userId).map((entry) => [
      entry.materialId,
      entry.payload.html,
    ]),
  );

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

function buildReviewCalendarData(input: {
  userId: string;
  settings: AppSettings;
  studyDays: StudyDayRecord[];
  pomodoroDays: PomodoroDaySummary[];
  pomodoroSessions: PomodoroSessionRecord[];
  totalPomodoro: { sessions: number; minutes: number };
  reviewDays?: ReviewDaySummary[];
}): ReviewCalendarData {
  const rawDays = input.reviewDays ?? listReviewHeatmapDays(input.userId, 120);
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const startDate = subDays(today, 83);
  const map = new Map(rawDays.map((day) => [day.date, day]));
  const days = Array.from({ length: 84 }, (_, index) => {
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
  for (let cursor = 0; cursor < 84; cursor += 1) {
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

export function getReviewCalendarData(userId: string): ReviewCalendarData {
  const today = new Date();
  const startDate = subDays(today, 83);
  const startDateKey = format(startDate, "yyyy-MM-dd");
  const endDateKey = format(addDays(today, 14), "yyyy-MM-dd");

  return buildReviewCalendarData({
    userId,
    settings: getAppSettings(userId),
    studyDays: listStudyDays(userId, startDateKey, endDateKey),
    pomodoroDays: listPomodoroDaySummaries(userId, startDateKey, endDateKey),
    pomodoroSessions: listPomodoroSessions(userId, startDateKey, endDateKey),
    totalPomodoro: getPomodoroTotals(userId),
  });
}

export async function getReviewCalendarDataForUser(userId: string): Promise<ReviewCalendarData> {
  const today = new Date();
  const startDate = subDays(today, 83);
  const startDateKey = format(startDate, "yyyy-MM-dd");
  const endDateKey = format(addDays(today, 14), "yyyy-MM-dd");

  try {
    const [settings, studyDays, pomodoroDays, pomodoroSessions, totalPomodoro, reviewDays] = await Promise.all([
      getSupabaseAppSettings(userId),
      listSupabaseStudyDays(userId, startDateKey, endDateKey),
      listSupabasePomodoroDaySummaries(userId, startDateKey, endDateKey),
      listSupabasePomodoroSessions(userId, startDateKey, endDateKey),
      getSupabasePomodoroTotals(userId),
      listSupabaseReviewHeatmapDays(userId, 120),
    ]);

    return buildReviewCalendarData({
      userId,
      settings,
      studyDays,
      pomodoroDays,
      pomodoroSessions,
      totalPomodoro,
      reviewDays,
    });
  } catch (error) {
    warnProductivityFallback("read calendar", error);
    return getReviewCalendarData(userId);
  }
}

export function getSettingsData(userId: string): AppSettings {
  return getAppSettings(userId);
}

export async function getSettingsDataForUser(userId: string): Promise<AppSettings> {
  try {
    return await getSupabaseAppSettings(userId);
  } catch (error) {
    warnProductivityFallback("read settings", error);
    return getSettingsData(userId);
  }
}

export async function saveAppSettings(userId: string, input: unknown) {
  const parsed = appSettingsSchema.parse(input);

  try {
    return await updateSupabaseAppSettings(userId, parsed);
  } catch (error) {
    warnProductivityFallback("save settings", error);
    return updateAppSettings(userId, parsed);
  }
}

export async function saveStudyDay(userId: string, input: unknown) {
  const parsed = studyDaySchema.parse(input);
  const payload = {
    userId,
    date: parsed.date,
    tasks:
      parsed.tasks?.map((task) => ({
        id: task.id || crypto.randomUUID(),
        text: task.text,
        completed: task.completed ?? false,
        carriedFromDate: task.carriedFromDate ?? null,
        priority: task.priority ?? "normal",
      })) ?? [],
  };

  try {
    return await upsertSupabaseStudyDay(payload);
  } catch (error) {
    warnProductivityFallback("save study day", error);
    return upsertStudyDay(payload);
  }
}

export async function savePomodoroSession(userId: string, input: unknown) {
  const parsed = pomodoroSessionSchema.parse(input);
  const payload = {
    userId,
    intention: parsed.intention ?? null,
    focusMinutes: parsed.focusMinutes,
    breakMinutes: parsed.breakMinutes,
  };

  try {
    await insertSupabasePomodoroSession(payload);
  } catch (error) {
    warnProductivityFallback("save pomodoro", error);
    insertPomodoroSession(payload);
  }

  return { ok: true };
}

function buildCourseTrackData(userId: string, baseSubjects: ReturnType<typeof listCourseSubjects>): CourseTrackData {
  const topicInsights = getDashboardData(userId).topicInsights;
  const cards = listAllCards(userId);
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
        const text = `${card.materialTitle} ${card.topic} ${card.prompt}`.toLowerCase();
        return normalizeTerms(`${subject.name} ${chapter.title}`).some((term) => text.includes(term));
      });
      const weakCardPenalty = relatedCards.reduce((penalty, card) => {
        if (card.repetitions === 0) return penalty + 4;
        if (card.ease < 2.25) return penalty + 7;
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

export function getCourseTrackData(userId: string): CourseTrackData {
  return buildCourseTrackData(userId, listCourseSubjects(userId));
}

export async function getCourseTrackDataForUser(userId: string): Promise<CourseTrackData> {
  try {
    return buildCourseTrackData(userId, await listSupabaseCourseSubjects(userId));
  } catch (error) {
    warnCourseTrackFallback("read", error);
    return getCourseTrackData(userId);
  }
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
      href: "/flashcards",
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
      href: "/pomodoro",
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

export function getOverviewData(userId: string): AppOverviewData {
  const dashboard = getDashboardData(userId);
  const calendar = getReviewCalendarData(userId);
  const courseTrack = getCourseTrackData(userId);
  const settings = getSettingsData(userId);

  return {
    dashboard,
    calendar,
    courseTrack,
    settings,
    revisionQueue: getSmartRevisionQueue({ dashboard, calendar, courseTrack, settings }),
  };
}

export async function getOverviewDataForUser(userId: string): Promise<AppOverviewData> {
  const dashboard = getDashboardData(userId);
  const [calendar, courseTrack, settings] = await Promise.all([
    getReviewCalendarDataForUser(userId),
    getCourseTrackDataForUser(userId),
    getSettingsDataForUser(userId),
  ]);

  return {
    dashboard,
    calendar,
    courseTrack,
    settings,
    revisionQueue: getSmartRevisionQueue({ dashboard, calendar, courseTrack, settings }),
  };
}

export function getLibraryPageData(userId: string): LibraryPageData {
  const dashboard = getDashboardData(userId);
  return {
    llm: dashboard.llm,
    stats: dashboard.stats,
    materials: dashboard.materials,
    folders: listFolders(userId),
    topicInsights: dashboard.topicInsights,
  };
}

export async function getLibraryPageDataForUser(userId: string): Promise<LibraryPageData> {
  try {
    const [materials, folders] = await Promise.all([
      listSupabaseMaterials(userId),
      listSupabaseFolders(userId),
    ]);
    const paperInsights = listAnalysesByKind<PaperInsightsAnalysis>("paper-insights", userId).map(
      (entry) => entry.payload,
    );

    return {
      llm: getLlmStatus(),
      stats: {
        textbooks: materials.filter((material) => material.category === "textbook").length,
        papers: materials.filter((material) => material.category === "past-paper").length,
        questionBanks: materials.filter((material) => material.category === "question-bank").length,
        totalCards: 0,
        dueCards: 0,
      },
      materials,
      folders,
      topicInsights: aggregateTopicInsights(paperInsights),
    };
  } catch (error) {
    warnMaterialsFallback("read library", error);
    return getLibraryPageData(userId);
  }
}

export function getFlashcardsPageData(userId: string): FlashcardsPageData {
  const dashboard = getDashboardData(userId);
  return {
    llm: dashboard.llm,
    dueCards: listDueCards(userId, 24),
    allCards: listAllCards(userId),
    materials: dashboard.materials,
    calendar: getReviewCalendarData(userId),
  };
}

export async function getFlashcardsPageDataForUser(userId: string): Promise<FlashcardsPageData> {
  try {
    const [dueCards, allCards, materials, calendar] = await Promise.all([
      listSupabaseDueCards(userId, 24),
      listSupabaseAllCards(userId),
      listSupabaseMaterials(userId),
      Promise.resolve(getReviewCalendarData(userId)),
    ]);

    return {
      llm: getLlmStatus(),
      dueCards,
      allCards,
      materials,
      calendar,
    };
  } catch (error) {
    warnStudyArtifactsFallback("read flashcards page", error);
    return {
      llm: getLlmStatus(),
      dueCards: listDueCards(userId, 24),
      allCards: listAllCards(userId),
      materials: listMaterials(userId),
      calendar: getReviewCalendarData(userId),
    };
  }
}

export function getNotesPageData(userId: string): NotesPageData {
  const materials = listMaterials(userId);
  return {
    llm: getDashboardData(userId).llm,
    guides: buildGuides(userId, materials).filter((guide) => guide.notes),
    lectureNotes: listLectureNotes(userId),
    folders: listFolders(userId),
    materials,
  };
}

export async function getNotesPageDataForUser(userId: string): Promise<NotesPageData> {
  try {
    const [materials, folders] = await Promise.all([
      listSupabaseMaterials(userId),
      listSupabaseFolders(userId),
    ]);
    const guides = await buildGuidesForUser(userId, materials);

    return {
      llm: getLlmStatus(),
      guides: guides.filter((guide) => guide.notes),
      lectureNotes: listLectureNotes(userId),
      folders,
      materials,
    };
  } catch (error) {
    warnStudyArtifactsFallback("read notes page", error);
    return getNotesPageData(userId);
  }
}

export function getSummariesPageData(userId: string): SummariesPageData {
  const materials = listMaterials(userId);
  return {
    llm: getDashboardData(userId).llm,
    guides: buildGuides(userId, materials).filter((guide) => guide.summary),
  };
}

export async function getSummariesPageDataForUser(userId: string): Promise<SummariesPageData> {
  try {
    const materials = await listSupabaseMaterials(userId);
    const guides = await buildGuidesForUser(userId, materials);

    return {
      llm: getLlmStatus(),
      guides: guides.filter((guide) => guide.summary),
    };
  } catch (error) {
    warnStudyArtifactsFallback("read summaries page", error);
    return getSummariesPageData(userId);
  }
}

export function getCourseTrackPageData(userId: string): CourseTrackPageData {
  return {
    courseTrack: getCourseTrackData(userId),
  };
}

export async function getCourseTrackPageDataForUser(userId: string): Promise<CourseTrackPageData> {
  return {
    courseTrack: await getCourseTrackDataForUser(userId),
  };
}

export async function createCourseSubject(userId: string, input: { name: string }) {
  const parsed = courseSubjectSchema.parse(input);

  try {
    return await insertSupabaseCourseSubject(userId, parsed.name);
  } catch (error) {
    warnCourseTrackFallback("create subject", error);
    return insertCourseSubject(userId, parsed.name);
  }
}

export async function createCourseChapter(userId: string, input: { subjectId: string; title: string }) {
  const parsed = courseChapterSchema.parse(input);

  try {
    return await insertSupabaseCourseChapter(userId, parsed);
  } catch (error) {
    warnCourseTrackFallback("create chapter", error);
    return insertCourseChapter(userId, parsed);
  }
}

export async function saveCourseChapterProgress(userId: string, input: {
  id: string;
  difficulty?: (typeof chapterDifficulties)[number];
  lectureDone: boolean;
  revision1Done: boolean;
  revision2Done: boolean;
  revision3Done: boolean;
}) {
  const parsed = courseChapterProgressSchema.parse(input);

  try {
    await updateSupabaseCourseChapterProgress(userId, parsed);
  } catch (error) {
    warnCourseTrackFallback("update chapter", error);
    updateCourseChapterProgress(userId, parsed);
  }
}

export async function removeCourseChapter(userId: string, id: string) {
  if (!id.trim()) {
    throw new Error("Choose a valid chapter to delete.");
  }

  try {
    await deleteSupabaseCourseChapter(id, userId);
  } catch (error) {
    warnCourseTrackFallback("delete chapter", error);
    deleteCourseChapter(id, userId);
  }
}

export async function removeCourseChapters(userId: string, ids: string[]) {
  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));

  if (uniqueIds.length === 0) {
    throw new Error("Select at least one chapter to delete.");
  }

  try {
    return await deleteSupabaseCourseChapters(uniqueIds, userId);
  } catch (error) {
    warnCourseTrackFallback("delete chapters", error);
    return deleteCourseChapters(uniqueIds, userId);
  }
}

export async function removeCourseSubject(userId: string, id: string) {
  if (!id.trim()) {
    throw new Error("Choose a valid subject to delete.");
  }

  try {
    await deleteSupabaseCourseSubject(id, userId);
  } catch (error) {
    warnCourseTrackFallback("delete subject", error);
    deleteCourseSubject(id, userId);
  }
}

export async function createManualFlashcard(userId: string, input: FlashcardDraft & { materialId?: string }) {
  const parsed = manualCardSchema.parse(input);
  const material = parsed.materialId
    ? await getMaterialForUser(userId, parsed.materialId)
    : getOrCreateCustomMaterial(userId);

  if (!material) {
    throw new Error("I couldn't create a home for your custom flashcards.");
  }

  const draft = {
    materialId: material.id,
    topic: parsed.topic,
    prompt: parsed.prompt,
    answer: parsed.answer,
    sourceExcerpt: parsed.sourceExcerpt,
    rank: parsed.rank ?? ("N" as CardRank),
  };

  const localMaterial = getMaterialById(material.id, userId);
  if (localMaterial) {
    insertManualCard(draft);
  }

  try {
    await mirrorMaterialToSupabase(userId, material);
    await insertSupabaseManualCard(userId, draft);
  } catch (error) {
    warnStudyArtifactsFallback("create flashcard", error);

    if (!localMaterial) {
      throw error;
    }
  }
}

export async function editFlashcard(userId: string, input: FlashcardDraft & { id: string; materialId?: string }) {
  const parsed = manualCardSchema.parse(input);
  const material = parsed.materialId
    ? await getMaterialForUser(userId, parsed.materialId)
    : getOrCreateCustomMaterial(userId);

  if (!material) {
    throw new Error("I couldn't find a material for this flashcard.");
  }

  const update = {
    id: input.id,
    materialId: material.id,
    topic: parsed.topic,
    prompt: parsed.prompt,
    answer: parsed.answer,
    sourceExcerpt: parsed.sourceExcerpt,
    rank: parsed.rank ?? ("N" as CardRank),
  };

  try {
    await updateSupabaseCard(update, userId);
  } catch (error) {
    warnStudyArtifactsFallback("update flashcard", error);
  }

  if (getMaterialById(material.id, userId)) {
    updateCard(update, userId);
  }
}

export async function moveFlashcardRank(userId: string, input: { id: string; rank: CardRank }) {
  try {
    await updateSupabaseCardRank(input.id, input.rank, userId);
  } catch (error) {
    warnStudyArtifactsFallback("update flashcard rank", error);
  }

  updateCardRank(input.id, input.rank, userId);
}

export async function removeFlashcard(userId: string, id: string) {
  try {
    await deleteSupabaseCard(id, userId);
  } catch (error) {
    warnStudyArtifactsFallback("delete flashcard", error);
  }

  deleteCard(id, userId);
}

export async function clearFlashcardLibrary(userId: string) {
  try {
    await deleteAllSupabaseCards(userId);
  } catch (error) {
    warnStudyArtifactsFallback("clear flashcards", error);
  }

  deleteAllCards(userId);
}

export async function importFlashcards(userId: string, cards: Array<FlashcardDraft & { materialId?: string }>) {
  const defaultMaterial = getOrCreateCustomMaterial(userId);

  if (!defaultMaterial) {
    throw new Error("I couldn't create a home for your imported flashcards.");
  }

  await mirrorMaterialToSupabase(userId, defaultMaterial);

  const parsedCards = await Promise.all(cards.map(async (card) => {
    const parsed = manualCardSchema.parse(card);
    const material = parsed.materialId ? await getMaterialForUser(userId, parsed.materialId) : defaultMaterial;

    if (!material) {
      throw new Error("Choose a material from your own workspace.");
    }

    return {
      materialId: material.id,
      topic: parsed.topic,
      prompt: parsed.prompt,
      answer: parsed.answer,
      sourceExcerpt: parsed.sourceExcerpt,
      rank: parsed.rank ?? ("N" as CardRank),
    };
  }));

  const localCards = parsedCards.filter((card) => getMaterialById(card.materialId, userId));
  if (localCards.length > 0) {
    insertCards(localCards);
  }

  try {
    await insertSupabaseCards(userId, parsedCards);
  } catch (error) {
    warnStudyArtifactsFallback("import flashcards", error);

    if (localCards.length === 0) {
      throw error;
    }
  }

  return parsedCards.length;
}

export async function regenerateFlashcardsForMaterial(userId: string, materialId: string) {
  const material = await getMaterialForUser(userId, materialId);

  if (!material) {
    throw new Error("I couldn't find that textbook.");
  }

  if (!hasAnyLlmProvider()) {
    throw new Error("No LLM provider is connected yet, so AI flashcard generation is unavailable.");
  }

  const generated = await generateFlashcardsWithLLM({
    title: material.title,
    subject: material.subject,
    category: material.category,
    content: material.content,
  });

  if (getMaterialById(material.id, userId)) {
    replaceCardsForMaterial(material.id, generated.flashcards);
  }

  try {
    await mirrorMaterialToSupabase(userId, material);
    await replaceSupabaseCardsForMaterial(material.id, userId, generated.flashcards);
  } catch (error) {
    warnStudyArtifactsFallback("regenerate flashcards", error);
  }

  return generated.flashcards.length;
}

export async function regenerateNotesForMaterial(userId: string, materialId: string) {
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
    });

    summary = generated.summary;
    notes = generated.notes;
  }

  const notebookPayload = { html: buildNotebookHtml({ title: material.title, summary, notes }) };

  if (getMaterialById(material.id, userId)) {
    upsertAnalysis(material.id, "summary", `${material.title} summary`, summary);
    upsertAnalysis(material.id, "notes", `${material.title} notes`, notes);
    upsertAnalysis(material.id, "notebook-html", `${material.title} notebook`, notebookPayload);
  }

  await mirrorMaterialToSupabase(userId, material);
  await Promise.all([
    mirrorAnalysisToSupabase(userId, material.id, "summary", `${material.title} summary`, summary),
    mirrorAnalysisToSupabase(userId, material.id, "notes", `${material.title} notes`, notes),
    mirrorAnalysisToSupabase(userId, material.id, "notebook-html", `${material.title} notebook`, notebookPayload),
  ]);

  return notes.sections.length;
}

export async function saveNotebookHtml(userId: string, input: { materialId: string; html: string }) {
  const material = await getMaterialForUser(userId, input.materialId);

  if (!material) {
    throw new Error("I couldn't find that notebook.");
  }

  if (getMaterialById(input.materialId, userId)) {
    upsertAnalysis(input.materialId, "notebook-html", `${material.title} notebook`, {
      html: input.html,
    });
  }

  await mirrorMaterialToSupabase(userId, material);
  await mirrorAnalysisToSupabase(userId, input.materialId, "notebook-html", `${material.title} notebook`, {
    html: input.html,
  });
}

export async function removeNotebookNotes(userId: string, materialId: string) {
  const material = await getMaterialForUser(userId, materialId);

  if (!material) {
    throw new Error("I couldn't find that notebook.");
  }

  if (getMaterialById(materialId, userId)) {
    deleteAnalysesForMaterial(materialId, ["summary", "notes", "notebook-html", "paper-topics"], userId);
  }

  try {
    await deleteSupabaseAnalysesForMaterial(materialId, ["summary", "notes", "notebook-html", "paper-topics"], userId);
  } catch (error) {
    warnStudyArtifactsFallback("delete notebook notes", error);
  }
}

export async function removeMaterial(userId: string, materialId: string) {
  deleteMaterial(materialId, userId);

  try {
    await deleteSupabaseMaterial(materialId, userId);
  } catch (error) {
    warnMaterialsFallback("delete material", error);
  }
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

  try {
    const folder =
      parsed.folderName && parsed.folderName.trim()
        ? await getOrCreateSupabaseFolder(input.userId, parsed.folderName)
        : null;
    folderId = folder?.id ?? folderId;

    if (folderId && !(await hasSupabaseFolder(input.userId, folderId))) {
      throw new Error("Choose a folder from your own workspace.");
    }
  } catch (error) {
    warnMaterialsFallback("resolve lecture note folder", error);
    const folder =
      parsed.folderName && parsed.folderName.trim()
        ? getOrCreateFolder(input.userId, parsed.folderName)
        : null;
    folderId = folder?.id ?? folderId;

    if (folderId && !listFolders(input.userId).some((candidate) => candidate.id === folderId)) {
      throw new Error("Choose a folder from your own workspace.");
    }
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
  const localFolderId = folderId && listFolders(input.userId).some((folder) => folder.id === folderId) ? folderId : null;
  const localMaterialId = materialId && getMaterialById(materialId, input.userId) ? materialId : null;

  insertLectureNote({
    userId: input.userId,
    title: parsed.title,
    folderId: localFolderId,
    materialId: localMaterialId,
    driveUrl,
    fileName,
    mimeType,
    localPath,
    preview: notePreview,
  });

  try {
    await mirrorLectureNoteToSupabase({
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
  } catch (error) {
    warnMaterialsFallback("mirror lecture note", error);
  }
}

export async function removeLectureNote(userId: string, id: string) {
  const note = getLectureNoteById(id, userId);

  if (!note) {
    throw new Error("I couldn't find that lecture note.");
  }

  deleteLectureNote(id, userId);

  await deleteStoredObject(note.localPath, userId);
}

export async function reviewCard(userId: string, input: { cardId: string; rating: number }) {
  const parsed = reviewSchema.parse(input);
  const localCard = getCardById(parsed.cardId, userId);
  let card = localCard;

  if (!card) {
    try {
      card = await getSupabaseCardById(parsed.cardId, userId);
    } catch (error) {
      warnStudyArtifactsFallback("read review card", error);
    }
  }

  if (!card) {
    throw new Error("I couldn't find that flashcard anymore.");
  }

  const next = nextReviewSchedule({
    dueAt: card.dueAt,
    intervalDays: card.intervalDays,
    ease: card.ease,
    repetitions: card.repetitions,
    rating: parsed.rating,
  });
  const reviewedAt = new Date().toISOString();
  const schedule = {
    id: card.id,
    dueAt: next.dueAt,
    intervalDays: next.intervalDays,
    ease: next.ease,
    repetitions: next.repetitions,
    lastReviewedAt: reviewedAt,
  };
  const review = {
    cardId: card.id,
    rating: parsed.rating,
    dueBefore: card.dueAt,
    dueAfter: next.dueAt,
  };

  if (localCard) {
    updateCardSchedule(schedule, userId);
    insertReviewLog(review);
    void Promise.all([
      updateSupabaseCardSchedule(schedule, userId),
      insertSupabaseReviewLog(review),
    ]).catch((error) => {
      warnStudyArtifactsFallback("mirror review", error);
    });
  } else {
    await updateSupabaseCardSchedule(schedule, userId);
    await insertSupabaseReviewLog(review);
  }

  return {
    ...card,
    dueAt: next.dueAt,
    intervalDays: next.intervalDays,
    ease: next.ease,
    repetitions: next.repetitions,
    lastReviewedAt: reviewedAt,
  };
}
