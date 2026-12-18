export const materialCategories = [
  "textbook",
  "past-paper",
  "question-bank",
] as const;

export type MaterialCategory = (typeof materialCategories)[number];

export const cardRanks = ["N", "S", "A", "B", "C"] as const;
export type CardRank = (typeof cardRanks)[number];

export const cardOrigins = ["official", "human", "ai"] as const;
export type CardOrigin = (typeof cardOrigins)[number];

export const chapterDifficulties = ["easy", "medium", "difficult"] as const;
export type ChapterDifficulty = (typeof chapterDifficulties)[number];

export const llmProviders = ["gemini", "openrouter", "groq"] as const;
export type LlmProvider = (typeof llmProviders)[number];

export interface LlmProviderStatus {
  provider: LlmProvider;
  label: string;
  connected: boolean;
  model: string;
}

export interface MaterialRecord {
  id: string;
  title: string;
  subject: string | null;
  category: MaterialCategory;
  folderId: string | null;
  folderName: string | null;
  fileName: string | null;
  mimeType: string | null;
  filePath: string | null;
  preview: string;
  wordCount: number;
  createdAt: string;
}

export interface MaterialDetail extends MaterialRecord {
  content: string;
}

export interface SummaryAnalysis {
  bullets: string[];
}

export interface NoteSection {
  title: string;
  bullets: string[];
}

export interface NotesAnalysis {
  sections: NoteSection[];
}

export interface HighlightLink {
  materialId: string;
  materialTitle: string;
  excerpt: string;
  score: number;
  matchingTerms: string[];
}

export interface TopicInsight {
  topic: string;
  frequency: number;
  sampleQuestions: string[];
  highlights: HighlightLink[];
}

export interface PaperTopicSeed {
  topic: string;
  frequency: number;
  sampleQuestions: string[];
}

export interface PaperInsightsAnalysis {
  topics: TopicInsight[];
}

export interface PaperTopicsAnalysis {
  topics: PaperTopicSeed[];
}

export interface StudyCardRecord {
  id: string;
  isOfficial: boolean;
  /** Library material a personal card is filed under; null for official cards and unfiled personal cards. */
  materialId: string | null;
  /** Short label for where the card lives: "FR · Ch 3 Title" for official cards, the material title for personal ones. */
  deckTitle: string;
  subjectCode: string | null;
  subjectName: string | null;
  chapterId: string | null;
  chapterNumber: string | null;
  chapterTitle: string | null;
  topic: string;
  prompt: string;
  answer: string;
  explanation: string | null;
  sourceExcerpt: string;
  sourcePage: number | null;
  origin: CardOrigin;
  contentVersion: number;
  rank: CardRank;
  dueAt: string;
  /** FSRS state: 0 New, 1 Learning, 2 Review, 3 Relearning. */
  state: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  lastReviewedAt: string | null;
  createdAt: string;
  /** Set only on past-paper MCQs shown as cards. */
  mcq?: McqDetails;
}

export interface McqDetails {
  options: string[];
  /** 'a'..'d', 'a/c' when ICAI accepts several, 'none' when it gave marks to all. */
  correctOption: string | null;
  caseTitle: string;
  caseBody: string;
  paperHref: string | null;
}

/** One set of MCQs for Cards. `available` counts everything due or unseen in the same scope. */
export interface McqSet {
  cards: StudyCardRecord[];
  available: number;
  total: number;
}

/** FSRS grades shown as the four review buttons. */
export const reviewRatings = [
  { value: 1, label: "Again", key: "1" },
  { value: 2, label: "Hard", key: "2" },
  { value: 3, label: "Good", key: "3" },
  { value: 4, label: "Easy", key: "4" },
] as const;

export interface FolderRecord {
  parentId?: string | null;
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
}

export interface LectureNoteRecord {
  id: string;
  title: string;
  folderId: string | null;
  folderName: string | null;
  materialId: string | null;
  materialTitle: string | null;
  driveUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  localPath: string | null;
  preview: string;
  createdAt: string;
}

export interface StudyGuide {
  materialId: string;
  materialTitle: string;
  category: MaterialCategory;
  summary: SummaryAnalysis | null;
  notes: NotesAnalysis | null;
  notebookHtml: string | null;
}

export interface ReviewHeatmapDay {
  date: string;
  reviews: number;
  averageRating: number;
}

export interface StudyDayRecord {
  date: string;
  target: string;
  studied: string;
  completed: boolean;
  tasks: StudyTaskRecord[];
  rolledFromDate: string | null;
  updatedAt: string;
}

export interface StudyTaskRecord {
  id: string;
  text: string;
  completed: boolean;
  carriedFromDate: string | null;
  priority: "normal" | "important";
}

export interface PomodoroDaySummary {
  date: string;
  sessions: number;
  minutes: number;
}

export interface PomodoroSessionRecord {
  task?: import("./focus-clock").TaskRef;
  id: string;
  intention: string | null;
  focusMinutes: number;
  breakMinutes: number;
  completedAt: string;
}

export interface PomodoroSummary {
  todaySessions: number;
  todayMinutes: number;
  weekSessions: number;
  weekMinutes: number;
  totalSessions: number;
  totalMinutes: number;
  days: PomodoroDaySummary[];
  sessions: PomodoroSessionRecord[];
}

export interface ReviewCalendarData {
  totalReviews: number;
  longestStreak: number;
  currentStreak: number;
  experiencePoints: number;
  level: number;
  nextLevelExperience: number;
  weeklyQuest: {
    title: string;
    progress: number;
    target: number;
    reward: string;
    complete: boolean;
  };
  badges: Array<{
    title: string;
    description: string;
    unlocked: boolean;
    progress: number;
    target: number;
  }>;
  days: ReviewHeatmapDay[];
  studyDays: StudyDayRecord[];
  pomodoro: PomodoroSummary;
}

export interface CourseChapterRecord {
  id: string;
  subjectId: string;
  title: string;
  difficulty: ChapterDifficulty;
  masteryScore: number;
  highYieldScore: number;
  priorityLabel: "High yield" | "Build mastery" | "Maintain";
  priorityReason: string;
  lectureDone: boolean;
  revision1Done: boolean;
  revision2Done: boolean;
  revision3Done: boolean;
  createdAt: string;
}

export interface CourseSubjectRecord {
  id: string;
  name: string;
  createdAt: string;
  chapters: CourseChapterRecord[];
  /** Focus minutes on this paper, in total and this week. Present only when study time was loaded. */
  studiedMinutes?: number;
  studiedWeekMinutes?: number;
}

export interface CourseTrackStats {
  subjects: number;
  chapters: number;
  completedSteps: number;
  totalSteps: number;
  completionPercent: number;
  lecturePercent: number;
  revisionPercent: number;
  /** Focus minutes on papers, in total and this week. Present only when study time was loaded. */
  studiedMinutes?: number;
  studiedWeekMinutes?: number;
}

export interface CourseTrackData {
  subjects: CourseSubjectRecord[];
  stats: CourseTrackStats;
}

export interface AppSettings {
  weeklyFocusHours?: number;
  monthlyFocusHours?: number;
  studyPlan?: import("./study-plan").StudyPlan;
  dailyFocusMinutes: number;
  weeklyReviewTarget: number;
  weeklyPomodoroTarget: number;
}

export interface AccountUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
  lastSignedInAt: string | null;
}

export interface DashboardData {
  stats: {
    textbooks: number;
    papers: number;
    questionBanks: number;
    totalCards: number;
    dueCards: number;
  };
  llm: {
    provider: LlmProvider | null;
    connected: boolean;
    model: string | null;
    providers: LlmProviderStatus[];
  };
  materials: MaterialRecord[];
  studyGuides: StudyGuide[];
  topicInsights: TopicInsight[];
  dueCards: StudyCardRecord[];
}

export interface RevisionQueueItem {
  id: string;
  title: string;
  detail: string;
  action: string;
  href: string;
  priority: "urgent" | "high" | "normal";
  metric: string;
}

export interface AppOverviewData {
  dashboard: DashboardData;
  calendar: ReviewCalendarData;
  courseTrack: CourseTrackData;
  settings: AppSettings;
  revisionQueue: RevisionQueueItem[];
}

export interface LibraryPageData {
  llm: DashboardData["llm"];
  stats: DashboardData["stats"];
  materials: MaterialRecord[];
  folders: FolderRecord[];
  topicInsights: TopicInsight[];
}

export interface FlashcardsPageData {
  /** Today's queue: due reviews first, then new cards up to the daily limit. */
  dueCards: StudyCardRecord[];
  counts: {
    dueReviews: number;
    newAvailable: number;
    newPerDay: number;
  };
  allCards: StudyCardRecord[];
  /** Official cards from past papers, RTPs and MTPs; other official cards are textbook cards. */
  pastPaperCardIds: string[];
  materials: MaterialRecord[];
  calendar: ReviewCalendarData;
}

export interface NotesPageData {
  llm: DashboardData["llm"];
  guides: StudyGuide[];
  lectureNotes: LectureNoteRecord[];
  folders: FolderRecord[];
  materials: MaterialRecord[];
}

export interface SummariesPageData {
  llm: DashboardData["llm"];
  guides: StudyGuide[];
}

export interface CourseTrackPageData {
  courseTrack: CourseTrackData;
}

export interface FlashcardDraft {
  topic: string;
  prompt: string;
  answer: string;
  sourceExcerpt: string;
  rank?: CardRank;
}

/** One row of an official deck upload. */
export interface OfficialDeckRow {
  subjectCode: string;
  subjectName: string;
  chapterNumber: string;
  chapterTitle: string;
  cardKey: string;
  topic: string;
  prompt: string;
  answer: string;
  explanation: string;
  sourcePage: number | null;
}

export interface OfficialDeckImportResult {
  subjectsCreated: number;
  chaptersCreated: number;
  cardsCreated: number;
  cardsUpdated: number;
  cardsUnchanged: number;
}

export interface CourseSummary {
  id: string;
  slug: string;
  name: string;
  isPublished: boolean;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    chapters: Array<{ id: string; number: string; title: string; cardCount: number }>;
  }>;
}
