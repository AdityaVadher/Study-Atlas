import "server-only";

import { addDays, differenceInCalendarDays, format, startOfWeek, subDays } from "date-fns";
import { writeFile } from "node:fs/promises";
import path from "node:path";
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
  deleteAllCards,
  deleteCard,
  deleteMaterial,
  getAppSettings,
  getMaterialDetailById,
  getMaterialById,
  getCardById,
  getPomodoroTotals,
  getOrCreateCustomMaterial,
  getOrCreateFolder,
  getNotesDirectory,
  insertCourseChapter,
  insertCourseSubject,
  insertManualCard,
  insertCards,
  insertLectureNote,
  insertMaterial,
  insertPomodoroSession,
  insertReviewLog,
  listAllCards,
  listAnalysesByKind,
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
import { getGeminiModel, hasGeminiKey } from "@/lib/gemini";
import { generateStudyPackWithLLM } from "@/lib/llm-study";
import { buildNotebookHtml } from "@/lib/notebook";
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
  type NotesAnalysis,
  type NotesPageData,
  type PaperInsightsAnalysis,
  type PaperTopicsAnalysis,
  type RevisionQueueItem,
  type ReviewCalendarData,
  type SummaryAnalysis,
  type SummariesPageData,
} from "@/lib/types";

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

async function refreshPaperInsights() {
  const materials = listMaterialDetails();
  const textbooks = materials.filter((material) => material.category === "textbook");
  const papers = materials.filter((material) => isPaperCategory(material.category));
  const paperTopics = new Map(
    listAnalysesByKind<PaperTopicsAnalysis>("paper-topics").map((entry) => [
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

  const folder =
    parsed.folderName && parsed.folderName.trim()
      ? getOrCreateFolder(parsed.folderName)
      : null;

  const material = insertMaterial({
    title: parsed.title,
    subject: parsed.subject?.trim() || null,
    category: parsed.category,
    folderId: folder?.id ?? (parsed.folderId?.trim() || null),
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

  let summary: SummaryAnalysis = {
    bullets: summarizeText(extracted.content, 5),
  };
  let notes: NotesAnalysis = {
    sections: buildNotes(extracted.content, 4),
  };
  let flashcards = generateFlashcards(extracted.content, 12);
  let paperTopics: PaperTopicsAnalysis | null = null;
  let generatedWithGemini = false;

  if (hasGeminiKey()) {
    try {
      const generated = await generateStudyPackWithLLM({
        title: material.title,
        subject: material.subject,
        category: material.category,
        content: extracted.content,
      });

      summary = generated.summary;
      notes = generated.notes;
      flashcards = generated.flashcards;
      paperTopics = { topics: generated.paperTopics };
      generatedWithGemini = true;
    } catch (error) {
      console.error("Gemini study generation failed, falling back to local heuristics.", error);
    }
  }

  upsertAnalysis(material.id, "summary", `${material.title} summary`, summary);
  upsertAnalysis(material.id, "notes", `${material.title} notes`, notes);
  upsertAnalysis(
    material.id,
    "notebook-html",
    `${material.title} notebook`,
    { html: buildNotebookHtml({ title: material.title, summary, notes }) },
  );
  replaceCardsForMaterial(material.id, flashcards, generatedWithGemini ? "ai" : "human");
  if (paperTopics && isPaperCategory(material.category)) {
    upsertAnalysis(material.id, "paper-topics", `${material.title} paper topics`, paperTopics);
  }

  await refreshPaperInsights();

  return material;
}

export function getDashboardData(): DashboardData {
  const materials = listMaterials();
  const summaries = new Map(
    listAnalysesByKind<SummaryAnalysis>("summary").map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notes = new Map(
    listAnalysesByKind<NotesAnalysis>("notes").map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notebookHtml = new Map(
    listAnalysesByKind<{ html: string }>("notebook-html").map((entry) => [
      entry.materialId,
      entry.payload.html,
    ]),
  );
  const paperInsights = listAnalysesByKind<PaperInsightsAnalysis>("paper-insights").map(
    (entry) => entry.payload,
  );

  return {
    stats: {
      textbooks: materials.filter((material) => material.category === "textbook").length,
      papers: materials.filter((material) => material.category === "past-paper").length,
      questionBanks: materials.filter((material) => material.category === "question-bank").length,
      totalCards: countCards(),
      dueCards: countDueCards(),
    },
    llm: {
      provider: "gemini",
      connected: hasGeminiKey(),
      model: hasGeminiKey() ? getGeminiModel() : null,
    },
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
    dueCards: listDueCards(8),
  };
}

function buildGuides(materials: ReturnType<typeof listMaterials>) {
  const summaries = new Map(
    listAnalysesByKind<SummaryAnalysis>("summary").map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notes = new Map(
    listAnalysesByKind<NotesAnalysis>("notes").map((entry) => [
      entry.materialId,
      entry.payload,
    ]),
  );
  const notebookHtml = new Map(
    listAnalysesByKind<{ html: string }>("notebook-html").map((entry) => [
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

export function getReviewCalendarData(): ReviewCalendarData {
  const settings = getAppSettings();
  const rawDays = listReviewHeatmapDays(120);
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const startDate = subDays(today, 83);
  const map = new Map(rawDays.map((day) => [day.date, day]));
  const days = Array.from({ length: 84 }, (_, index) => {
    const date = format(addDays(startDate, index), "yyyy-MM-dd");
    return map.get(date) ?? { date, reviews: 0, averageRating: 0 };
  });
  const studyDays = listStudyDays(
    format(startDate, "yyyy-MM-dd"),
    format(addDays(today, 14), "yyyy-MM-dd"),
  );
  const pomodoroDays = listPomodoroDaySummaries(
    format(startDate, "yyyy-MM-dd"),
    format(addDays(today, 14), "yyyy-MM-dd"),
  );
  const pomodoroSessions = listPomodoroSessions(
    format(startDate, "yyyy-MM-dd"),
    format(addDays(today, 14), "yyyy-MM-dd"),
  );
  const todayKey = format(today, "yyyy-MM-dd");
  const todayPomodoro = pomodoroDays.find((day) => day.date === todayKey);
  const weeklyPomodoroDays = pomodoroDays.filter((day) => new Date(day.date) >= weekStart);
  const totalPomodoro = getPomodoroTotals();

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
      target: settings.weeklyReviewTarget,
      reward: "+120 XP mindset boost",
      complete: weeklyReviews >= settings.weeklyReviewTarget,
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
    studyDays,
    pomodoro: {
      todaySessions: todayPomodoro?.sessions ?? 0,
      todayMinutes: todayPomodoro?.minutes ?? 0,
      weekSessions: weeklyPomodoroDays.reduce((sum, day) => sum + day.sessions, 0),
      weekMinutes: weeklyPomodoroDays.reduce((sum, day) => sum + day.minutes, 0),
      totalSessions: totalPomodoro.sessions,
      totalMinutes: totalPomodoro.minutes,
      days: pomodoroDays,
      sessions: pomodoroSessions,
    },
  };
}

export function getSettingsData(): AppSettings {
  return getAppSettings();
}

export function saveAppSettings(input: unknown) {
  const parsed = appSettingsSchema.parse(input);
  return updateAppSettings(parsed);
}

export function saveStudyDay(input: unknown) {
  const parsed = studyDaySchema.parse(input);

  return upsertStudyDay({
    date: parsed.date,
    tasks:
      parsed.tasks?.map((task) => ({
        id: task.id || crypto.randomUUID(),
        text: task.text,
        completed: task.completed ?? false,
        carriedFromDate: task.carriedFromDate ?? null,
        priority: task.priority ?? "normal",
      })) ?? [],
  });
}

export function savePomodoroSession(input: unknown) {
  const parsed = pomodoroSessionSchema.parse(input);

  insertPomodoroSession({
    intention: parsed.intention ?? null,
    focusMinutes: parsed.focusMinutes,
    breakMinutes: parsed.breakMinutes,
  });

  return { ok: true };
}

export function getCourseTrackData(): CourseTrackData {
  const topicInsights = getDashboardData().topicInsights;
  const cards = listAllCards();
  const subjects = listCourseSubjects().map((subject) => ({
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

export function getOverviewData(): AppOverviewData {
  const dashboard = getDashboardData();
  const calendar = getReviewCalendarData();
  const courseTrack = getCourseTrackData();
  const settings = getSettingsData();

  return {
    dashboard,
    calendar,
    courseTrack,
    settings,
    revisionQueue: getSmartRevisionQueue({ dashboard, calendar, courseTrack, settings }),
  };
}

export function getLibraryPageData(): LibraryPageData {
  const dashboard = getDashboardData();
  return {
    llm: dashboard.llm,
    stats: dashboard.stats,
    materials: dashboard.materials,
    folders: listFolders(),
    topicInsights: dashboard.topicInsights,
  };
}

export function getFlashcardsPageData(): FlashcardsPageData {
  const dashboard = getDashboardData();
  return {
    llm: dashboard.llm,
    dueCards: listDueCards(24),
    allCards: listAllCards(),
    materials: dashboard.materials,
    calendar: getReviewCalendarData(),
  };
}

export function getNotesPageData(): NotesPageData {
  const materials = listMaterials();
  return {
    llm: getDashboardData().llm,
    guides: buildGuides(materials).filter((guide) => guide.notes),
    lectureNotes: listLectureNotes(),
    folders: listFolders(),
    materials,
  };
}

export function getSummariesPageData(): SummariesPageData {
  const materials = listMaterials();
  return {
    llm: getDashboardData().llm,
    guides: buildGuides(materials).filter((guide) => guide.summary),
  };
}

export function getCourseTrackPageData(): CourseTrackPageData {
  return {
    courseTrack: getCourseTrackData(),
  };
}

export function createCourseSubject(input: { name: string }) {
  const parsed = courseSubjectSchema.parse(input);
  return insertCourseSubject(parsed.name);
}

export function createCourseChapter(input: { subjectId: string; title: string }) {
  const parsed = courseChapterSchema.parse(input);
  return insertCourseChapter(parsed);
}

export function saveCourseChapterProgress(input: {
  id: string;
  difficulty?: (typeof chapterDifficulties)[number];
  lectureDone: boolean;
  revision1Done: boolean;
  revision2Done: boolean;
  revision3Done: boolean;
}) {
  const parsed = courseChapterProgressSchema.parse(input);
  updateCourseChapterProgress(parsed);
}

export function createManualFlashcard(input: FlashcardDraft & { materialId?: string }) {
  const parsed = manualCardSchema.parse(input);
  const materialId = parsed.materialId || getOrCreateCustomMaterial()?.id;

  if (!materialId) {
    throw new Error("I couldn't create a home for your custom flashcards.");
  }

  insertManualCard({
    materialId,
    topic: parsed.topic,
    prompt: parsed.prompt,
    answer: parsed.answer,
    sourceExcerpt: parsed.sourceExcerpt,
    rank: parsed.rank ?? "N",
  });
}

export function editFlashcard(input: FlashcardDraft & { id: string; materialId?: string }) {
  const parsed = manualCardSchema.parse(input);
  const materialId = parsed.materialId || getOrCreateCustomMaterial()?.id;

  if (!materialId) {
    throw new Error("I couldn't find a material for this flashcard.");
  }

  updateCard({
    id: input.id,
    materialId,
    topic: parsed.topic,
    prompt: parsed.prompt,
    answer: parsed.answer,
    sourceExcerpt: parsed.sourceExcerpt,
    rank: parsed.rank ?? "N",
  });
}

export function moveFlashcardRank(input: { id: string; rank: CardRank }) {
  updateCardRank(input.id, input.rank);
}

export function removeFlashcard(id: string) {
  deleteCard(id);
}

export function clearFlashcardLibrary() {
  deleteAllCards();
}

export function importFlashcards(cards: Array<FlashcardDraft & { materialId?: string }>) {
  const defaultMaterialId = getOrCreateCustomMaterial()?.id;

  if (!defaultMaterialId) {
    throw new Error("I couldn't create a home for your imported flashcards.");
  }

  const parsedCards = cards.map((card) => {
    const parsed = manualCardSchema.parse(card);
    return {
      materialId: parsed.materialId || defaultMaterialId,
      topic: parsed.topic,
      prompt: parsed.prompt,
      answer: parsed.answer,
      sourceExcerpt: parsed.sourceExcerpt,
      rank: parsed.rank ?? "N",
    };
  });

  insertCards(parsedCards);
  return parsedCards.length;
}

export async function regenerateFlashcardsForMaterial(materialId: string) {
  const material = getMaterialDetailById(materialId);

  if (!material) {
    throw new Error("I couldn't find that textbook.");
  }

  if (!hasGeminiKey()) {
    throw new Error("Gemini is not connected yet, so AI flashcard generation is unavailable.");
  }

  const generated = await generateStudyPackWithLLM({
    title: material.title,
    subject: material.subject,
    category: material.category,
    content: material.content,
  });

  replaceCardsForMaterial(material.id, generated.flashcards);
  return generated.flashcards.length;
}

export async function regenerateNotesForMaterial(materialId: string) {
  const material = getMaterialDetailById(materialId);

  if (!material) {
    throw new Error("I couldn't find that textbook.");
  }

  let summary: SummaryAnalysis = {
    bullets: summarizeText(material.content, 5),
  };
  let notes: NotesAnalysis = {
    sections: buildNotes(material.content, 6),
  };

  if (hasGeminiKey()) {
    const generated = await generateStudyPackWithLLM({
      title: material.title,
      subject: material.subject,
      category: material.category,
      content: material.content,
    });

    summary = generated.summary;
    notes = generated.notes;
  }

  upsertAnalysis(material.id, "summary", `${material.title} summary`, summary);
  upsertAnalysis(material.id, "notes", `${material.title} notes`, notes);
  upsertAnalysis(
    material.id,
    "notebook-html",
    `${material.title} notebook`,
    { html: buildNotebookHtml({ title: material.title, summary, notes }) },
  );

  return notes.sections.length;
}

export function saveNotebookHtml(input: { materialId: string; html: string }) {
  const material = getMaterialById(input.materialId);

  if (!material) {
    throw new Error("I couldn't find that notebook.");
  }

  upsertAnalysis(input.materialId, "notebook-html", `${material.title} notebook`, {
    html: input.html,
  });
}

export function removeMaterial(materialId: string) {
  deleteMaterial(materialId);
}

export async function createLectureNote(input: {
  title: string;
  folderId?: string;
  folderName?: string;
  materialId?: string;
  driveUrl?: string;
  noteText?: string;
  file: File | null;
}) {
  const parsed = lectureNoteSchema.parse(input);
  const folder =
    parsed.folderName && parsed.folderName.trim()
      ? getOrCreateFolder(parsed.folderName)
      : null;
  const folderId = folder?.id ?? (parsed.folderId?.trim() || null);
  const materialId = parsed.materialId?.trim() || null;
  const driveUrl = parsed.driveUrl?.trim() || null;
  let fileName: string | null = null;
  let mimeType: string | null = null;
  let localPath: string | null = null;

  if (input.file) {
    const safeName = input.file.name.replace(/[^\w.\- ]+/g, "_");
    const storedName = `${crypto.randomUUID()}-${safeName}`;
    const target = path.join(getNotesDirectory(), storedName);
    const bytes = Buffer.from(await input.file.arrayBuffer());
    await writeFile(target, bytes);
    fileName = input.file.name;
    mimeType = input.file.type || null;
    localPath = target;
  }

  const preview =
    parsed.noteText?.trim() ||
    (driveUrl ? "Google Drive lecture note linked for revision." : "") ||
    (fileName ? `Uploaded lecture note: ${fileName}` : "");

  if (!preview) {
    throw new Error("Add a note file, Drive link, or short note text.");
  }

  insertLectureNote({
    title: parsed.title,
    folderId,
    materialId,
    driveUrl,
    fileName,
    mimeType,
    localPath,
    preview: createPreview(preview),
  });
}

export function reviewCard(input: { cardId: string; rating: number }) {
  const parsed = reviewSchema.parse(input);
  const card = getCardById(parsed.cardId);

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

  updateCardSchedule({
    id: card.id,
    dueAt: next.dueAt,
    intervalDays: next.intervalDays,
    ease: next.ease,
    repetitions: next.repetitions,
    lastReviewedAt: reviewedAt,
  });

  insertReviewLog({
    cardId: card.id,
    rating: parsed.rating,
    dueBefore: card.dueAt,
    dueAfter: next.dueAt,
  });

  return {
    ...card,
    dueAt: next.dueAt,
    intervalDays: next.intervalDays,
    ease: next.ease,
    repetitions: next.repetitions,
    lastReviewedAt: reviewedAt,
  };
}
