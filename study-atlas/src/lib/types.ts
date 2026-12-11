export const materialCategories = [
  "textbook",
  "past-paper",
  "question-bank",
] as const;

export type MaterialCategory = (typeof materialCategories)[number];

export const cardRanks = ["N", "S", "A", "B", "C"] as const;
export type CardRank = (typeof cardRanks)[number];

export const cardOrigins = ["ai", "human"] as const;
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
  materialId: string;
  materialTitle: string;
  topic: string;
  prompt: string;
  answer: string;
  sourceExcerpt: string;
  origin: CardOrigin;
  rank: CardRank;
  dueAt: string;
  intervalDays: number;
  ease: number;
  repetitions: number;
  lastReviewedAt: string | null;
  createdAt: string;
}

export interface FolderRecord {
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
}

export interface CourseTrackStats {
  subjects: number;
  chapters: number;
  completedSteps: number;
  totalSteps: number;
  completionPercent: number;
  lecturePercent: number;
  revisionPercent: number;
}

export interface CourseTrackData {
  subjects: CourseSubjectRecord[];
  stats: CourseTrackStats;
}

export interface AppSettings {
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
  llm: DashboardData["llm"];
  dueCards: StudyCardRecord[];
  allCards: StudyCardRecord[];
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
