import "server-only";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";

import type {
  FlashcardDraft,
  CardOrigin,
  CardRank,
  ChapterDifficulty,
  AppSettings,
  AccountUser,
  CourseChapterRecord,
  CourseSubjectRecord,
  FolderRecord,
  LectureNoteRecord,
  MaterialCategory,
  MaterialDetail,
  MaterialRecord,
  PomodoroDaySummary,
  PomodoroSessionRecord,
  StudyCardRecord,
  StudyDayRecord,
  StudyTaskRecord,
} from "@/lib/types";

const dataDirectory =
  process.env.STUDY_ATLAS_DATA_DIR ||
  (process.env.VERCEL
    ? path.join("/tmp", "study-atlas-data")
    : path.join(/* turbopackIgnore: true */ process.cwd(), "data"));
const uploadsDirectory = path.join(dataDirectory, "uploads");
const notesDirectory = path.join(dataDirectory, "lecture-notes");
const databasePath = path.join(dataDirectory, "studyhub.sqlite");

function createDatabase() {
  mkdirSync(uploadsDirectory, { recursive: true });
  mkdirSync(notesDirectory, { recursive: true });

  const database = new Database(databasePath);
  database.pragma("busy_timeout = 5000");
  database.pragma("foreign_keys = ON");

  database.exec(`
    CREATE TABLE IF NOT EXISTS materials (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      subject TEXT,
      category TEXT NOT NULL,
      folder_id TEXT,
      file_name TEXT,
      mime_type TEXT,
      file_path TEXT,
      preview TEXT NOT NULL,
      content TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, name),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lecture_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      folder_id TEXT,
      material_id TEXT,
      drive_url TEXT,
      file_name TEXT,
      mime_type TEXT,
      local_path TEXT,
      preview TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(folder_id) REFERENCES folders(id) ON DELETE SET NULL,
      FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,
      material_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS analyses_material_kind_idx
      ON analyses(material_id, kind);

    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      material_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      prompt TEXT NOT NULL,
      answer TEXT NOT NULL,
      source_excerpt TEXT NOT NULL,
      origin TEXT NOT NULL DEFAULT 'human',
      rank TEXT NOT NULL DEFAULT 'N',
      due_at TEXT NOT NULL,
      interval_days INTEGER NOT NULL,
      ease REAL NOT NULL,
      repetitions INTEGER NOT NULL,
      last_reviewed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(material_id) REFERENCES materials(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS review_logs (
      id TEXT PRIMARY KEY,
      card_id TEXT NOT NULL,
      rating INTEGER NOT NULL,
      due_before TEXT NOT NULL,
      due_after TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(card_id) REFERENCES cards(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS course_subjects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, name),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS course_chapters (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL,
      title TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      lecture_done INTEGER NOT NULL DEFAULT 0,
      revision1_done INTEGER NOT NULL DEFAULT 0,
      revision2_done INTEGER NOT NULL DEFAULT 0,
      revision3_done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY(subject_id) REFERENCES course_subjects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_days (
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT '',
      studied TEXT NOT NULL DEFAULT '',
      tasks TEXT NOT NULL DEFAULT '[]',
      completed INTEGER NOT NULL DEFAULT 0,
      rolled_from_date TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id, date),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pomodoro_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      intention TEXT,
      focus_minutes INTEGER NOT NULL,
      break_minutes INTEGER NOT NULL,
      completed_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id, key),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_signed_in_at TEXT
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS email_verifications_email_idx
      ON email_verifications(email);

    CREATE INDEX IF NOT EXISTS email_verifications_expires_at_idx
      ON email_verifications(expires_at);

    CREATE TABLE IF NOT EXISTS user_drive_connections (
      user_id TEXT PRIMARY KEY,
      refresh_token TEXT NOT NULL,
      folder_id TEXT NOT NULL,
      connected_email TEXT,
      connected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx
      ON user_sessions(user_id);

    CREATE INDEX IF NOT EXISTS user_sessions_expires_at_idx
      ON user_sessions(expires_at);
  `);

  const materialColumns = database
    .prepare<unknown[], { name: string }>("PRAGMA table_info(materials)")
    .all()
    .map((column) => column.name);

  if (!materialColumns.includes("folder_id")) {
    database.exec("ALTER TABLE materials ADD COLUMN folder_id TEXT");
  }

  const cardColumns = database
    .prepare<unknown[], { name: string }>("PRAGMA table_info(cards)")
    .all()
    .map((column) => column.name);

  if (!cardColumns.includes("origin")) {
    database.exec("ALTER TABLE cards ADD COLUMN origin TEXT NOT NULL DEFAULT 'human'");
  }

  if (!cardColumns.includes("rank")) {
    database.exec("ALTER TABLE cards ADD COLUMN rank TEXT NOT NULL DEFAULT 'N'");
  }

  const studyDayColumns = database
    .prepare<unknown[], { name: string }>("PRAGMA table_info(study_days)")
    .all()
    .map((column) => column.name);

  if (!studyDayColumns.includes("tasks")) {
    database.exec("ALTER TABLE study_days ADD COLUMN tasks TEXT NOT NULL DEFAULT '[]'");
  }

  const courseChapterColumns = database
    .prepare<unknown[], { name: string }>("PRAGMA table_info(course_chapters)")
    .all()
    .map((column) => column.name);

  if (!courseChapterColumns.includes("difficulty")) {
    database.exec("ALTER TABLE course_chapters ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'medium'");
  }

  return database;
}

let db: ReturnType<typeof createDatabase> | null = null;

function getDb() {
  if (!db) {
    db = createDatabase();
  }

  return db;
}

type MaterialRow = {
  id: string;
  user_id: string;
  title: string;
  subject: string | null;
  category: MaterialCategory;
  folder_id: string | null;
  folder_name: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_path: string | null;
  preview: string;
  content: string;
  word_count: number;
  created_at: string;
};

type FolderRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
};

type LectureNoteRow = {
  id: string;
  user_id: string;
  title: string;
  folder_id: string | null;
  folder_name: string | null;
  material_id: string | null;
  material_title: string | null;
  drive_url: string | null;
  file_name: string | null;
  mime_type: string | null;
  local_path: string | null;
  preview: string;
  created_at: string;
};

type AnalysisRow = {
  id: string;
  material_id: string;
  kind: string;
  title: string;
  payload: string;
  created_at: string;
  updated_at: string;
};

type CardRow = {
  id: string;
  material_id: string;
  material_title: string;
  topic: string;
  prompt: string;
  answer: string;
  source_excerpt: string;
  origin: CardOrigin;
  rank: CardRank;
  due_at: string;
  interval_days: number;
  ease: number;
  repetitions: number;
  last_reviewed_at: string | null;
  created_at: string;
};

type ReviewDayRow = {
  date: string;
  reviews: number;
  average_rating: number;
};

type PomodoroDayRow = {
  date: string;
  sessions: number;
  minutes: number | null;
};

type PomodoroTotalRow = {
  sessions: number;
  minutes: number | null;
};

type PomodoroSessionRow = {
  id: string;
  user_id: string;
  intention: string | null;
  focus_minutes: number;
  break_minutes: number;
  completed_at: string;
};

type StudyDayRow = {
  user_id: string;
  date: string;
  target: string;
  studied: string;
  tasks: string;
  completed: number;
  rolled_from_date: string | null;
  updated_at: string;
};

type CourseSubjectRow = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
};

type CourseChapterRow = {
  id: string;
  subject_id: string;
  title: string;
  difficulty: ChapterDifficulty;
  lecture_done: number;
  revision1_done: number;
  revision2_done: number;
  revision3_done: number;
  created_at: string;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
  last_signed_in_at: string | null;
};

type SessionUserRow = UserRow & {
  session_id: string;
  expires_at: string;
};

type EmailVerificationRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  otp_hash: string;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
};

type UserDriveConnectionRow = {
  user_id: string;
  refresh_token: string;
  folder_id: string;
  connected_email: string | null;
  connected_at: string;
  updated_at: string;
};

function toMaterialRecord(row: MaterialRow): MaterialRecord {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    category: row.category,
    folderId: row.folder_id,
    folderName: row.folder_name,
    fileName: row.file_name,
    mimeType: row.mime_type,
    filePath: row.file_path,
    preview: row.preview,
    wordCount: row.word_count,
    createdAt: row.created_at,
  };
}

function toFolderRecord(row: FolderRow): FolderRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: row.created_at,
  };
}

function toLectureNoteRecord(row: LectureNoteRow): LectureNoteRecord {
  return {
    id: row.id,
    title: row.title,
    folderId: row.folder_id,
    folderName: row.folder_name,
    materialId: row.material_id,
    materialTitle: row.material_title,
    driveUrl: row.drive_url,
    fileName: row.file_name,
    mimeType: row.mime_type,
    localPath: row.local_path,
    preview: row.preview,
    createdAt: row.created_at,
  };
}

function toMaterialDetail(row: MaterialRow): MaterialDetail {
  return {
    ...toMaterialRecord(row),
    content: row.content,
  };
}

function toStudyCardRecord(row: CardRow): StudyCardRecord {
  return {
    id: row.id,
    materialId: row.material_id,
    materialTitle: row.material_title,
    topic: row.topic,
    prompt: row.prompt,
    answer: row.answer,
    sourceExcerpt: row.source_excerpt,
    origin: row.origin,
    rank: row.rank,
    dueAt: row.due_at,
    intervalDays: row.interval_days,
    ease: row.ease,
    repetitions: row.repetitions,
    lastReviewedAt: row.last_reviewed_at,
    createdAt: row.created_at,
  };
}

function toCourseChapterRecord(row: CourseChapterRow): CourseChapterRecord {
  return {
    id: row.id,
    subjectId: row.subject_id,
    title: row.title,
    difficulty: row.difficulty,
    masteryScore: 0,
    highYieldScore: 0,
    priorityLabel: "Maintain",
    priorityReason: "No analytics calculated yet.",
    lectureDone: Boolean(row.lecture_done),
    revision1Done: Boolean(row.revision1_done),
    revision2Done: Boolean(row.revision2_done),
    revision3Done: Boolean(row.revision3_done),
    createdAt: row.created_at,
  };
}

function toStudyDayRecord(row: StudyDayRow): StudyDayRecord {
  const parsedTasks = JSON.parse(row.tasks || "[]") as Partial<StudyTaskRecord>[];
  const tasks = parsedTasks
    .filter((task) => typeof task.text === "string" && task.text.trim())
    .map((task) => ({
      id: typeof task.id === "string" ? task.id : crypto.randomUUID(),
      text: String(task.text).trim(),
      completed: Boolean(task.completed),
      carriedFromDate: typeof task.carriedFromDate === "string" ? task.carriedFromDate : null,
      priority: task.priority === "important" ? "important" : "normal",
    })) satisfies StudyTaskRecord[];

  if (tasks.length === 0 && row.target.trim()) {
    tasks.push({
      id: crypto.randomUUID(),
      text: row.target.trim(),
      completed: Boolean(row.completed),
      carriedFromDate: row.rolled_from_date,
      priority: row.rolled_from_date ? "important" : "normal",
    });
  }

  return {
    date: row.date,
    target: row.target,
    studied: row.studied,
    completed: Boolean(row.completed),
    tasks,
    rolledFromDate: row.rolled_from_date,
    updatedAt: row.updated_at,
  };
}

function toAccountUser(row: UserRow): AccountUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
    lastSignedInAt: row.last_signed_in_at,
  };
}

export function getUploadsDirectory() {
  return uploadsDirectory;
}

export function getNotesDirectory() {
  return notesDirectory;
}

export function insertMaterial(input: {
  userId: string;
  title: string;
  subject: string | null;
  category: MaterialCategory;
  folderId: string | null;
  fileName: string | null;
  mimeType: string | null;
  filePath: string | null;
  preview: string;
  content: string;
  wordCount: number;
}) {
  const db = getDb();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO materials (
        id, user_id, title, subject, category, folder_id, file_name, mime_type, file_path,
        preview, content, word_count, created_at
      )
      VALUES (
        @id, @user_id, @title, @subject, @category, @folder_id, @file_name, @mime_type, @file_path,
        @preview, @content, @word_count, @created_at
      )
    `,
  ).run({
    id,
    user_id: input.userId,
    title: input.title,
    subject: input.subject,
    category: input.category,
    folder_id: input.folderId,
    file_name: input.fileName,
    mime_type: input.mimeType,
    file_path: input.filePath,
    preview: input.preview,
    content: input.content,
    word_count: input.wordCount,
    created_at: createdAt,
  });

  return getMaterialById(id, input.userId);
}

export function getMaterialById(id: string, userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], MaterialRow>(
      `
        SELECT materials.*, folders.name AS folder_name
        FROM materials
        LEFT JOIN folders ON folders.id = materials.folder_id AND folders.user_id = materials.user_id
        WHERE materials.id = ? AND materials.user_id = ?
      `,
    )
    .get(id, userId);

  return row ? toMaterialRecord(row) : null;
}

export function getMaterialDetailById(id: string, userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], MaterialRow>(
      `
        SELECT materials.*, folders.name AS folder_name
        FROM materials
        LEFT JOIN folders ON folders.id = materials.folder_id AND folders.user_id = materials.user_id
        WHERE materials.id = ? AND materials.user_id = ?
      `,
    )
    .get(id, userId);

  return row ? toMaterialDetail(row) : null;
}

export function listMaterials(userId: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], MaterialRow>(
      `
        SELECT materials.*, folders.name AS folder_name
        FROM materials
        LEFT JOIN folders ON folders.id = materials.folder_id AND folders.user_id = materials.user_id
        WHERE materials.user_id = ?
        ORDER BY COALESCE(folders.name, 'zzz'), datetime(materials.created_at) DESC
      `,
    )
    .all(userId);

  return rows.map(toMaterialRecord);
}

export function listMaterialDetails(userId: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], MaterialRow>(
      `
        SELECT materials.*, folders.name AS folder_name
        FROM materials
        LEFT JOIN folders ON folders.id = materials.folder_id AND folders.user_id = materials.user_id
        WHERE materials.user_id = ?
        ORDER BY COALESCE(folders.name, 'zzz'), datetime(materials.created_at) DESC
      `,
    )
    .all(userId);

  return rows.map(toMaterialDetail);
}

export function listFolders(userId: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], FolderRow>(
      "SELECT * FROM folders WHERE user_id = ? ORDER BY lower(name) ASC",
    )
    .all(userId);

  return rows.map(toFolderRecord);
}

export function getOrCreateFolder(userId: string, name: string, description: string | null = null) {
  const trimmed = name.trim();

  if (!trimmed) {
    return null;
  }

  const db = getDb();
  const existing = db
    .prepare<unknown[], FolderRow>(
      "SELECT * FROM folders WHERE user_id = ? AND lower(name) = lower(?) LIMIT 1",
    )
    .get(userId, trimmed);

  if (existing) {
    return toFolderRecord(existing);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `
      INSERT INTO folders (id, user_id, name, description, created_at)
      VALUES (@id, @user_id, @name, @description, @created_at)
    `,
  ).run({
    id,
    user_id: userId,
    name: trimmed,
    description,
    created_at: createdAt,
  });

  const folder = db
    .prepare<unknown[], FolderRow>("SELECT * FROM folders WHERE id = ?")
    .get(id);

  return folder ? toFolderRecord(folder) : null;
}

export function deleteMaterial(id: string, userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM materials WHERE id = ? AND user_id = ?").run(id, userId);
}

export function deleteAnalysesForMaterial(id: string, kinds: string[], userId: string) {
  if (kinds.length === 0) {
    return 0;
  }

  const db = getDb();
  const placeholders = kinds.map(() => "?").join(",");
  return db
    .prepare(
      `DELETE FROM analyses
       WHERE material_id IN (SELECT id FROM materials WHERE id = ? AND user_id = ?)
       AND kind IN (${placeholders})`,
    )
    .run(id, userId, ...kinds).changes;
}

export function upsertAnalysis(
  materialId: string,
  kind: string,
  title: string,
  payload: unknown,
) {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO analyses (
        id, material_id, kind, title, payload, created_at, updated_at
      )
      VALUES (
        @id, @material_id, @kind, @title, @payload, @created_at, @updated_at
      )
      ON CONFLICT(material_id, kind)
      DO UPDATE SET
        title = excluded.title,
        payload = excluded.payload,
        updated_at = excluded.updated_at
    `,
  ).run({
    id: crypto.randomUUID(),
    material_id: materialId,
    kind,
    title,
    payload: JSON.stringify(payload),
    created_at: now,
    updated_at: now,
  });
}

export function listAnalysesByKindForUser<T>(kind: string, userId: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], AnalysisRow>(
      `
        SELECT analyses.*
        FROM analyses
        INNER JOIN materials ON materials.id = analyses.material_id
        WHERE analyses.kind = ? AND materials.user_id = ?
        ORDER BY datetime(analyses.updated_at) DESC
      `,
    )
    .all(kind, userId);

  return rows.map((row) => ({
    materialId: row.material_id,
    title: row.title,
    payload: JSON.parse(row.payload) as T,
    updatedAt: row.updated_at,
  }));
}

export function replaceCardsForMaterial(
  materialId: string,
  cards: FlashcardDraft[],
  origin: CardOrigin = "ai",
) {
  const db = getDb();
  const transaction = db.transaction((drafts: FlashcardDraft[]) => {
    db.prepare("DELETE FROM cards WHERE material_id = ?").run(materialId);

    const insert = db.prepare(`
      INSERT INTO cards (
        id, material_id, topic, prompt, answer, source_excerpt, origin, rank, due_at,
        interval_days, ease, repetitions, last_reviewed_at, created_at
      )
      VALUES (
        @id, @material_id, @topic, @prompt, @answer, @source_excerpt, @origin, @rank, @due_at,
        @interval_days, @ease, @repetitions, @last_reviewed_at, @created_at
      )
    `);

    const createdAt = new Date().toISOString();

    drafts.forEach((card) => {
      insert.run({
        id: crypto.randomUUID(),
        material_id: materialId,
        topic: card.topic,
        prompt: card.prompt,
        answer: card.answer,
        source_excerpt: card.sourceExcerpt,
        origin,
        rank: card.rank ?? "N",
        due_at: createdAt,
        interval_days: 0,
        ease: 2.5,
        repetitions: 0,
        last_reviewed_at: null,
        created_at: createdAt,
      });
    });
  });

  transaction(cards);
}

export function countCards(userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], { total: number }>(
      `
        SELECT COUNT(*) AS total
        FROM cards
        INNER JOIN materials ON materials.id = cards.material_id
        WHERE materials.user_id = ?
      `,
    )
    .get(userId);

  return row?.total ?? 0;
}

export function listAllCards(userId: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], CardRow>(
      `
        SELECT
          cards.*,
          materials.title AS material_title
        FROM cards
        INNER JOIN materials ON materials.id = cards.material_id
        WHERE materials.user_id = ?
        ORDER BY datetime(cards.due_at) ASC, datetime(cards.created_at) DESC
      `,
    )
    .all(userId);

  return rows.map(toStudyCardRecord);
}

export function listDueCards(userId: string, limit = 8) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], CardRow>(
      `
        SELECT
          cards.*,
          materials.title AS material_title
        FROM cards
        INNER JOIN materials ON materials.id = cards.material_id
        WHERE materials.user_id = ? AND datetime(cards.due_at) <= datetime('now')
        ORDER BY datetime(cards.due_at) ASC, datetime(cards.created_at) ASC
        LIMIT ?
      `,
    )
    .all(userId, limit);

  return rows.map(toStudyCardRecord);
}

export function countDueCards(userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], { total: number }>(
      `
        SELECT COUNT(*) AS total
        FROM cards
        INNER JOIN materials ON materials.id = cards.material_id
        WHERE materials.user_id = ? AND datetime(cards.due_at) <= datetime('now')
      `,
    )
    .get(userId);

  return row?.total ?? 0;
}

export function getCardById(id: string, userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], CardRow>(
      `
        SELECT
          cards.*,
          materials.title AS material_title
        FROM cards
        INNER JOIN materials ON materials.id = cards.material_id
        WHERE cards.id = ? AND materials.user_id = ?
      `,
    )
    .get(id, userId);

  return row ? toStudyCardRecord(row) : null;
}

export function updateCardSchedule(input: {
  id: string;
  dueAt: string;
  intervalDays: number;
  ease: number;
  repetitions: number;
  lastReviewedAt: string;
}, userId: string) {
  const db = getDb();
  db.prepare(
    `
      UPDATE cards
      SET
        due_at = @due_at,
        interval_days = @interval_days,
        ease = @ease,
        repetitions = @repetitions,
        last_reviewed_at = @last_reviewed_at
      WHERE id = @id
        AND material_id IN (SELECT id FROM materials WHERE user_id = @user_id)
    `,
  ).run({
    id: input.id,
    user_id: userId,
    due_at: input.dueAt,
    interval_days: input.intervalDays,
    ease: input.ease,
    repetitions: input.repetitions,
    last_reviewed_at: input.lastReviewedAt,
  });
}

export function insertReviewLog(input: {
  cardId: string;
  rating: number;
  dueBefore: string;
  dueAfter: string;
}) {
  const db = getDb();
  db.prepare(
    `
      INSERT INTO review_logs (
        id, card_id, rating, due_before, due_after, created_at
      )
      VALUES (
        @id, @card_id, @rating, @due_before, @due_after, @created_at
      )
    `,
  ).run({
    id: crypto.randomUUID(),
    card_id: input.cardId,
    rating: input.rating,
    due_before: input.dueBefore,
    due_after: input.dueAfter,
    created_at: new Date().toISOString(),
  });
}

export function getOrCreateCustomMaterial(userId: string) {
  const db = getDb();
  const existing = db
    .prepare<unknown[], MaterialRow>(
      `
        SELECT materials.*, folders.name AS folder_name
        FROM materials
        LEFT JOIN folders ON folders.id = materials.folder_id AND folders.user_id = materials.user_id
        WHERE materials.title = ? AND materials.user_id = ?
        ORDER BY datetime(materials.created_at) ASC
        LIMIT 1
      `,
    )
    .get("Personal Flashcards", userId);

  if (existing) {
    return toMaterialRecord(existing);
  }

  return insertMaterial({
    userId,
    title: "Personal Flashcards",
    subject: "Self-authored",
    category: "textbook",
    folderId: null,
    fileName: null,
    mimeType: null,
    filePath: null,
    preview: "Your own handcrafted flashcards live here.",
    content: "This material stores flashcards you created manually inside the app.",
    wordCount: 11,
  });
}

export function insertManualCard(input: FlashcardDraft & { materialId: string }) {
  const db = getDb();
  const createdAt = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO cards (
        id, material_id, topic, prompt, answer, source_excerpt, origin, rank, due_at,
        interval_days, ease, repetitions, last_reviewed_at, created_at
      )
      VALUES (
        @id, @material_id, @topic, @prompt, @answer, @source_excerpt, @origin, @rank, @due_at,
        @interval_days, @ease, @repetitions, @last_reviewed_at, @created_at
      )
    `,
  ).run({
    id: crypto.randomUUID(),
    material_id: input.materialId,
    topic: input.topic,
    prompt: input.prompt,
    answer: input.answer,
    source_excerpt: input.sourceExcerpt,
    origin: "human",
    rank: input.rank ?? "N",
    due_at: createdAt,
    interval_days: 0,
    ease: 2.5,
    repetitions: 0,
    last_reviewed_at: null,
    created_at: createdAt,
  });
}

export function insertCards(input: Array<FlashcardDraft & { materialId: string }>) {
  const db = getDb();
  const insert = db.prepare(`
    INSERT INTO cards (
      id, material_id, topic, prompt, answer, source_excerpt, origin, rank, due_at,
      interval_days, ease, repetitions, last_reviewed_at, created_at
    )
    VALUES (
      @id, @material_id, @topic, @prompt, @answer, @source_excerpt, @origin, @rank, @due_at,
      @interval_days, @ease, @repetitions, @last_reviewed_at, @created_at
    )
  `);
  const transaction = db.transaction((cards: Array<FlashcardDraft & { materialId: string }>) => {
    const createdAt = new Date().toISOString();
    cards.forEach((card) => {
      insert.run({
        id: crypto.randomUUID(),
        material_id: card.materialId,
        topic: card.topic,
        prompt: card.prompt,
        answer: card.answer,
        source_excerpt: card.sourceExcerpt,
        origin: "human",
        rank: card.rank ?? "N",
        due_at: createdAt,
        interval_days: 0,
        ease: 2.5,
        repetitions: 0,
        last_reviewed_at: null,
        created_at: createdAt,
      });
    });
  });

  transaction(input);
}

export function updateCard(input: FlashcardDraft & { id: string; materialId: string }, userId: string) {
  const db = getDb();
  db.prepare(
    `
      UPDATE cards
      SET
        material_id = @material_id,
        topic = @topic,
        prompt = @prompt,
        answer = @answer,
        source_excerpt = @source_excerpt,
        rank = @rank
      WHERE id = @id
        AND material_id IN (SELECT id FROM materials WHERE user_id = @user_id)
        AND @material_id IN (SELECT id FROM materials WHERE user_id = @user_id)
    `,
  ).run({
    id: input.id,
    user_id: userId,
    material_id: input.materialId,
    topic: input.topic,
    prompt: input.prompt,
    answer: input.answer,
    source_excerpt: input.sourceExcerpt,
    rank: input.rank ?? "N",
  });
}

export function updateCardRank(id: string, rank: CardRank, userId: string) {
  const db = getDb();
  db.prepare(
    "UPDATE cards SET rank = ? WHERE id = ? AND material_id IN (SELECT id FROM materials WHERE user_id = ?)",
  ).run(rank, id, userId);
}

export function deleteCard(id: string, userId: string) {
  const db = getDb();
  db.prepare(
    "DELETE FROM cards WHERE id = ? AND material_id IN (SELECT id FROM materials WHERE user_id = ?)",
  ).run(id, userId);
}

export function deleteAllCards(userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM cards WHERE material_id IN (SELECT id FROM materials WHERE user_id = ?)").run(userId);
}

export function insertLectureNote(input: {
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
  const db = getDb();
  db.prepare(
    `
      INSERT INTO lecture_notes (
        id, user_id, title, folder_id, material_id, drive_url, file_name,
        mime_type, local_path, preview, created_at
      )
      VALUES (
        @id, @user_id, @title, @folder_id, @material_id, @drive_url, @file_name,
        @mime_type, @local_path, @preview, @created_at
      )
    `,
  ).run({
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
}

export function listLectureNotes(userId: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], LectureNoteRow>(
      `
        SELECT
          lecture_notes.*,
          folders.name AS folder_name,
          materials.title AS material_title
        FROM lecture_notes
        LEFT JOIN folders ON folders.id = lecture_notes.folder_id AND folders.user_id = lecture_notes.user_id
        LEFT JOIN materials ON materials.id = lecture_notes.material_id AND materials.user_id = lecture_notes.user_id
        WHERE lecture_notes.user_id = ?
        ORDER BY datetime(lecture_notes.created_at) DESC
      `,
    )
    .all(userId);

  return rows.map(toLectureNoteRecord);
}

export function getLectureNoteById(id: string, userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], LectureNoteRow>(
      `
        SELECT
          lecture_notes.*,
          folders.name AS folder_name,
          materials.title AS material_title
        FROM lecture_notes
        LEFT JOIN folders ON folders.id = lecture_notes.folder_id AND folders.user_id = lecture_notes.user_id
        LEFT JOIN materials ON materials.id = lecture_notes.material_id AND materials.user_id = lecture_notes.user_id
        WHERE lecture_notes.id = ? AND lecture_notes.user_id = ?
      `,
    )
    .get(id, userId);

  return row ? toLectureNoteRecord(row) : null;
}

export function deleteLectureNote(id: string, userId: string) {
  return getDb().prepare("DELETE FROM lecture_notes WHERE id = ? AND user_id = ?").run(id, userId).changes;
}

export function listReviewHeatmapDays(userId: string, limit = 120) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], ReviewDayRow>(
      `
        SELECT
          date(review_logs.created_at) AS date,
          COUNT(*) AS reviews,
          AVG(rating) AS average_rating
        FROM review_logs
        INNER JOIN cards ON cards.id = review_logs.card_id
        INNER JOIN materials ON materials.id = cards.material_id
        WHERE materials.user_id = ?
        GROUP BY date(review_logs.created_at)
        ORDER BY date(review_logs.created_at) DESC
        LIMIT ?
      `,
    )
    .all(userId, limit);

  return rows
    .map((row) => ({
      date: row.date,
      reviews: row.reviews,
      averageRating: Number(row.average_rating.toFixed(2)),
    }))
    .reverse();
}

export function listStudyDays(userId: string, startDate: string, endDate: string) {
  const db = getDb();
  const rows = db
    .prepare<unknown[], StudyDayRow>(
      `
        SELECT *
        FROM study_days
        WHERE user_id = ? AND date >= ? AND date <= ?
        ORDER BY date ASC
      `,
    )
    .all(userId, startDate, endDate);

  return rows.map(toStudyDayRecord);
}

export function insertPomodoroSession(input: {
  userId: string;
  intention: string | null;
  focusMinutes: number;
  breakMinutes: number;
}) {
  const db = getDb();
  const completedAt = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO pomodoro_sessions (id, user_id, intention, focus_minutes, break_minutes, completed_at)
      VALUES (@id, @user_id, @intention, @focus_minutes, @break_minutes, @completed_at)
    `,
  ).run({
    id: crypto.randomUUID(),
    user_id: input.userId,
    intention: input.intention?.trim() || null,
    focus_minutes: input.focusMinutes,
    break_minutes: input.breakMinutes,
    completed_at: completedAt,
  });
}

export function listPomodoroDaySummaries(userId: string, startDate: string, endDate: string): PomodoroDaySummary[] {
  const db = getDb();
  const rows = db
    .prepare<unknown[], PomodoroDayRow>(
      `
        SELECT
          date(completed_at) AS date,
          COUNT(*) AS sessions,
          SUM(focus_minutes) AS minutes
        FROM pomodoro_sessions
        WHERE user_id = ? AND date(completed_at) >= ? AND date(completed_at) <= ?
        GROUP BY date(completed_at)
        ORDER BY date(completed_at) ASC
      `,
    )
    .all(userId, startDate, endDate);

  return rows.map((row) => ({
    date: row.date,
    sessions: row.sessions,
    minutes: row.minutes ?? 0,
  }));
}

export function listPomodoroSessions(userId: string, startDate: string, endDate: string): PomodoroSessionRecord[] {
  const db = getDb();
  const rows = db
    .prepare<unknown[], PomodoroSessionRow>(
      `
        SELECT *
        FROM pomodoro_sessions
        WHERE user_id = ? AND date(completed_at) >= ? AND date(completed_at) <= ?
        ORDER BY datetime(completed_at) ASC
      `,
    )
    .all(userId, startDate, endDate);

  return rows.map((row) => ({
    id: row.id,
    intention: row.intention,
    focusMinutes: row.focus_minutes,
    breakMinutes: row.break_minutes,
    completedAt: row.completed_at,
  }));
}

export function getPomodoroTotals(userId: string) {
  const db = getDb();
  const row = db
    .prepare<unknown[], PomodoroTotalRow>(
      `
        SELECT
          COUNT(*) AS sessions,
          SUM(focus_minutes) AS minutes
        FROM pomodoro_sessions
        WHERE user_id = ?
      `,
    )
    .get(userId);

  return {
    sessions: row?.sessions ?? 0,
    minutes: row?.minutes ?? 0,
  };
}

export function upsertStudyDay(input: {
  userId: string;
  date: string;
  tasks: StudyTaskRecord[];
}) {
  const db = getDb();
  const updatedAt = new Date().toISOString();
  const tasks = input.tasks
    .map((task) => ({
      id: task.id || crypto.randomUUID(),
      text: task.text.trim(),
      completed: Boolean(task.completed),
      carriedFromDate: task.carriedFromDate,
      priority: task.priority === "important" ? "important" : "normal",
    }))
    .filter((task) => task.text);
  const completed = tasks.length > 0 && tasks.every((task) => task.completed);

  db.prepare(
    `
      INSERT INTO study_days (user_id, date, target, studied, tasks, completed, rolled_from_date, updated_at)
      VALUES (@user_id, @date, @target, '', @tasks, @completed, NULL, @updated_at)
      ON CONFLICT(user_id, date) DO UPDATE SET
        target = excluded.target,
        studied = excluded.studied,
        tasks = excluded.tasks,
        completed = excluded.completed,
        updated_at = excluded.updated_at
    `,
  ).run({
    user_id: input.userId,
    date: input.date,
    target: tasks.map((task) => task.text).join("\n"),
    tasks: JSON.stringify(tasks),
    completed: completed ? 1 : 0,
    updated_at: updatedAt,
  });

  const nextDate = new Date(`${input.date}T12:00:00`);
  nextDate.setDate(nextDate.getDate() + 1);
  const nextDateKey = nextDate.toISOString().slice(0, 10);
  const unfinishedCarryForwardTasks = tasks
    .filter((task) => !task.completed)
    .map((task) => ({
      id: crypto.randomUUID(),
      text: task.text,
      completed: false,
      carriedFromDate: input.date,
      priority: "important" as const,
    }));

  if (unfinishedCarryForwardTasks.length > 0) {
    const nextDay = db
      .prepare<unknown[], StudyDayRow>("SELECT * FROM study_days WHERE user_id = ? AND date = ?")
      .get(input.userId, nextDateKey);
    const nextTasks = nextDay ? toStudyDayRecord(nextDay).tasks : [];
    const keptNextTasks = nextTasks.filter((task) => task.carriedFromDate !== input.date);
    const mergedNextTasks = [...unfinishedCarryForwardTasks, ...keptNextTasks];

    db.prepare(
      `
        INSERT INTO study_days (user_id, date, target, studied, tasks, completed, rolled_from_date, updated_at)
        VALUES (@user_id, @date, @target, '', @tasks, 0, @rolled_from_date, @updated_at)
        ON CONFLICT(user_id, date) DO UPDATE SET
          target = excluded.target,
          tasks = excluded.tasks,
          completed = excluded.completed,
          rolled_from_date = excluded.rolled_from_date,
          updated_at = excluded.updated_at
      `,
    ).run({
      user_id: input.userId,
      date: nextDateKey,
      target: mergedNextTasks.map((task) => task.text).join("\n"),
      tasks: JSON.stringify(mergedNextTasks),
      rolled_from_date: input.date,
      updated_at: updatedAt,
    });
  } else {
    const nextDay = db
      .prepare<unknown[], StudyDayRow>("SELECT * FROM study_days WHERE user_id = ? AND date = ?")
      .get(input.userId, nextDateKey);

    if (nextDay) {
      const nextRecord = toStudyDayRecord(nextDay);
      const keptNextTasks = nextRecord.tasks.filter((task) => task.carriedFromDate !== input.date);

      if (keptNextTasks.length === 0 && !nextRecord.studied.trim()) {
        db.prepare("DELETE FROM study_days WHERE user_id = ? AND date = ? AND rolled_from_date = ?").run(
          input.userId,
          nextDateKey,
          input.date,
        );
      } else if (keptNextTasks.length !== nextRecord.tasks.length) {
        db.prepare(
          `
            UPDATE study_days
            SET target = @target,
              tasks = @tasks,
              completed = @completed,
              updated_at = @updated_at
            WHERE user_id = @user_id AND date = @date
          `,
        ).run({
          user_id: input.userId,
          date: nextDateKey,
          target: keptNextTasks.map((task) => task.text).join("\n"),
          tasks: JSON.stringify(keptNextTasks),
          completed: keptNextTasks.length > 0 && keptNextTasks.every((task) => task.completed) ? 1 : 0,
          updated_at: updatedAt,
        });
      }
    }
  }

  const saved = db
    .prepare<unknown[], StudyDayRow>("SELECT * FROM study_days WHERE user_id = ? AND date = ?")
    .get(input.userId, input.date);

  if (!saved) {
    throw new Error("The study day could not be saved.");
  }

  return toStudyDayRecord(saved);
}

export function insertCourseSubject(userId: string, name: string) {
  const trimmed = name.trim();

  if (!trimmed) {
    throw new Error("Subject name is required.");
  }

  const db = getDb();
  const existing = db
    .prepare<unknown[], CourseSubjectRow>(
      "SELECT * FROM course_subjects WHERE user_id = ? AND lower(name) = lower(?) LIMIT 1",
    )
    .get(userId, trimmed);

  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      createdAt: existing.created_at,
      chapters: [],
    } satisfies CourseSubjectRecord;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `
      INSERT INTO course_subjects (id, user_id, name, created_at)
      VALUES (@id, @user_id, @name, @created_at)
    `,
  ).run({
    id,
    user_id: userId,
    name: trimmed,
    created_at: createdAt,
  });

  return {
    id,
    name: trimmed,
    createdAt,
    chapters: [],
  } satisfies CourseSubjectRecord;
}

export function insertCourseChapter(userId: string, input: { subjectId: string; title: string }) {
  const title = input.title.trim();

  if (!title) {
    throw new Error("Chapter name is required.");
  }

  const db = getDb();
  const subject = db
    .prepare<unknown[], CourseSubjectRow>("SELECT * FROM course_subjects WHERE id = ? AND user_id = ?")
    .get(input.subjectId, userId);

  if (!subject) {
    throw new Error("Choose a valid subject before adding a chapter.");
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `
      INSERT INTO course_chapters (
        id, subject_id, title, difficulty, lecture_done, revision1_done, revision2_done,
        revision3_done, created_at
      )
      VALUES (
        @id, @subject_id, @title, 'medium', 0, 0, 0, 0, @created_at
      )
    `,
  ).run({
    id,
    subject_id: input.subjectId,
    title,
    created_at: createdAt,
  });

  return {
    id,
    subjectId: input.subjectId,
    title,
    difficulty: "medium",
    masteryScore: 0,
    highYieldScore: 0,
    priorityLabel: "Maintain",
    priorityReason: "New chapter added.",
    lectureDone: false,
    revision1Done: false,
    revision2Done: false,
    revision3Done: false,
    createdAt,
  } satisfies CourseChapterRecord;
}

export function updateCourseChapterProgress(userId: string, input: {
  id: string;
  difficulty?: ChapterDifficulty;
  lectureDone: boolean;
  revision1Done: boolean;
  revision2Done: boolean;
  revision3Done: boolean;
}) {
  const db = getDb();
  db.prepare(
    `
      UPDATE course_chapters
      SET
        difficulty = COALESCE(@difficulty, difficulty),
        lecture_done = @lecture_done,
        revision1_done = @revision1_done,
        revision2_done = @revision2_done,
        revision3_done = @revision3_done
      WHERE id = @id
        AND subject_id IN (SELECT id FROM course_subjects WHERE user_id = @user_id)
    `,
  ).run({
    id: input.id,
    user_id: userId,
    difficulty: input.difficulty ?? null,
    lecture_done: input.lectureDone ? 1 : 0,
    revision1_done: input.revision1Done ? 1 : 0,
    revision2_done: input.revision2Done ? 1 : 0,
    revision3_done: input.revision3Done ? 1 : 0,
  });
}

export function deleteCourseChapter(id: string, userId: string) {
  getDb()
    .prepare("DELETE FROM course_chapters WHERE id = ? AND subject_id IN (SELECT id FROM course_subjects WHERE user_id = ?)")
    .run(id, userId);
}

export function deleteCourseChapters(ids: string[], userId: string) {
  if (ids.length === 0) {
    return 0;
  }

  const db = getDb();
  const deleteChapter = db.prepare(
    "DELETE FROM course_chapters WHERE id = ? AND subject_id IN (SELECT id FROM course_subjects WHERE user_id = ?)",
  );
  const transaction = db.transaction((chapterIds: string[]) =>
    chapterIds.reduce((total, id) => total + deleteChapter.run(id, userId).changes, 0),
  );

  return transaction(ids);
}

export function deleteCourseSubject(id: string, userId: string) {
  getDb().prepare("DELETE FROM course_subjects WHERE id = ? AND user_id = ?").run(id, userId);
}

export function listCourseSubjects(userId: string) {
  const db = getDb();
  const subjects = db
    .prepare<unknown[], CourseSubjectRow>(
      "SELECT * FROM course_subjects WHERE user_id = ? ORDER BY lower(name) ASC",
    )
    .all(userId);
  const chapters = db
    .prepare<unknown[], CourseChapterRow>(
      `
        SELECT course_chapters.*
        FROM course_chapters
        INNER JOIN course_subjects ON course_subjects.id = course_chapters.subject_id
        WHERE course_subjects.user_id = ?
        ORDER BY datetime(course_chapters.created_at) ASC
      `,
    )
    .all(userId)
    .map(toCourseChapterRecord);

  return subjects.map<CourseSubjectRecord>((subject) => ({
    id: subject.id,
    name: subject.name,
    createdAt: subject.created_at,
    chapters: chapters.filter((chapter) => chapter.subjectId === subject.id),
  }));
}

export const defaultAppSettings: AppSettings = {
  dailyFocusMinutes: 120,
  weeklyReviewTarget: 25,
  weeklyPomodoroTarget: 10,
};

export function getAppSettings(userId: string): AppSettings {
  const db = getDb();
  const rows = db
    .prepare<unknown[], { key: string; value: string }>("SELECT key, value FROM app_settings WHERE user_id = ?")
    .all(userId);
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    dailyFocusMinutes:
      Number(values.get("dailyFocusMinutes")) || defaultAppSettings.dailyFocusMinutes,
    weeklyReviewTarget:
      Number(values.get("weeklyReviewTarget")) || defaultAppSettings.weeklyReviewTarget,
    weeklyPomodoroTarget:
      Number(values.get("weeklyPomodoroTarget")) || defaultAppSettings.weeklyPomodoroTarget,
  };
}

export function updateAppSettings(userId: string, input: Partial<AppSettings>) {
  const db = getDb();
  const current = getAppSettings(userId);
  const next: AppSettings = {
    dailyFocusMinutes: input.dailyFocusMinutes ?? current.dailyFocusMinutes,
    weeklyReviewTarget: input.weeklyReviewTarget ?? current.weeklyReviewTarget,
    weeklyPomodoroTarget: input.weeklyPomodoroTarget ?? current.weeklyPomodoroTarget,
  };
  const updatedAt = new Date().toISOString();
  const upsert = db.prepare(
    `
      INSERT INTO app_settings (user_id, key, value, updated_at)
      VALUES (@user_id, @key, @value, @updated_at)
      ON CONFLICT(user_id, key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `,
  );
  const transaction = db.transaction((settings: AppSettings) => {
    Object.entries(settings).forEach(([key, value]) => {
      upsert.run({
        user_id: userId,
        key,
        value: String(value),
        updated_at: updatedAt,
      });
    });
  });

  transaction(next);

  return next;
}

export function createEmailVerification(input: {
  name: string;
  email: string;
  passwordHash: string;
  otpHash: string;
  expiresAt: string;
}) {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare("DELETE FROM email_verifications WHERE email = ? AND consumed_at IS NULL").run(input.email);

  const id = crypto.randomUUID();
  db.prepare(
    `
      INSERT INTO email_verifications (
        id, name, email, password_hash, otp_hash, expires_at, consumed_at, created_at
      )
      VALUES (@id, @name, @email, @password_hash, @otp_hash, @expires_at, NULL, @created_at)
    `,
  ).run({
    id,
    name: input.name,
    email: input.email,
    password_hash: input.passwordHash,
    otp_hash: input.otpHash,
    expires_at: input.expiresAt,
    created_at: now,
  });

  return { id, email: input.email, expiresAt: input.expiresAt };
}

export function getEmailVerificationByEmail(email: string) {
  return getDb()
    .prepare<unknown[], EmailVerificationRow>(
      "SELECT * FROM email_verifications WHERE email = ? AND consumed_at IS NULL ORDER BY datetime(created_at) DESC LIMIT 1",
    )
    .get(email);
}

export function markEmailVerificationConsumed(id: string) {
  return getDb()
    .prepare("UPDATE email_verifications SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL")
    .run(new Date().toISOString(), id).changes;
}

export function deleteExpiredEmailVerifications() {
  return getDb().prepare("DELETE FROM email_verifications WHERE datetime(expires_at) <= datetime('now')").run().changes;
}

export type StoragePreference = "local" | "google-drive";

export function getUserStoragePreference(userId: string): StoragePreference {
  const row = getDb()
    .prepare<unknown[], { value: string }>("SELECT value FROM app_settings WHERE user_id = ? AND key = 'storageProvider'")
    .get(userId);

  return row?.value === "google-drive" ? "google-drive" : "local";
}

export function updateUserStoragePreference(userId: string, provider: StoragePreference) {
  const updatedAt = new Date().toISOString();
  getDb()
    .prepare(
      `
        INSERT INTO app_settings (user_id, key, value, updated_at)
        VALUES (?, 'storageProvider', ?, ?)
        ON CONFLICT(user_id, key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at
      `,
    )
    .run(userId, provider, updatedAt);

  return getUserStoragePreference(userId);
}

export function getUserDriveConnection(userId: string) {
  return getDb()
    .prepare<unknown[], UserDriveConnectionRow>("SELECT * FROM user_drive_connections WHERE user_id = ?")
    .get(userId) ?? null;
}

export function upsertUserDriveConnection(input: {
  userId: string;
  refreshToken: string;
  folderId: string;
  connectedEmail: string | null;
}) {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `
        INSERT INTO user_drive_connections (
          user_id, refresh_token, folder_id, connected_email, connected_at, updated_at
        )
        VALUES (@user_id, @refresh_token, @folder_id, @connected_email, @connected_at, @updated_at)
        ON CONFLICT(user_id) DO UPDATE SET
          refresh_token = excluded.refresh_token,
          folder_id = excluded.folder_id,
          connected_email = excluded.connected_email,
          updated_at = excluded.updated_at
      `,
    )
    .run({
      user_id: input.userId,
      refresh_token: input.refreshToken,
      folder_id: input.folderId,
      connected_email: input.connectedEmail,
      connected_at: now,
      updated_at: now,
    });
}

export function deleteUserDriveConnection(userId: string) {
  return getDb().prepare("DELETE FROM user_drive_connections WHERE user_id = ?").run(userId).changes;
}

export function createUser(input: {
  id?: string;
  name: string;
  email: string;
  passwordHash: string;
}) {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO users (id, name, email, password_hash, created_at, last_signed_in_at)
      VALUES (@id, @name, @email, @password_hash, @created_at, NULL)
    `,
  ).run({
    id,
    name: input.name,
    email: input.email.toLowerCase(),
    password_hash: input.passwordHash,
    created_at: createdAt,
  });

  return getUserById(id);
}

export function getUserByEmail(email: string) {
  const db = getDb();
  const row = db
    .prepare<[string], UserRow>("SELECT * FROM users WHERE email = ?")
    .get(email.toLowerCase());

  return row ?? null;
}

export function getUserById(id: string) {
  const db = getDb();
  const row = db.prepare<[string], UserRow>("SELECT * FROM users WHERE id = ?").get(id);

  return row ? toAccountUser(row) : null;
}

export function updateUserPasswordHash(userId: string, passwordHash: string) {
  return getDb()
    .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
    .run(passwordHash, userId).changes;
}

export function getAccountUserBySessionTokenHash(tokenHash: string) {
  const db = getDb();
  const row = db
    .prepare<[string, string], SessionUserRow>(
      `
        SELECT
          users.*,
          user_sessions.id AS session_id,
          user_sessions.expires_at AS expires_at
        FROM user_sessions
        JOIN users ON users.id = user_sessions.user_id
        WHERE user_sessions.token_hash = ?
          AND user_sessions.expires_at > ?
      `,
    )
    .get(tokenHash, new Date().toISOString());

  return row ? toAccountUser(row) : null;
}

export function insertUserSession(input: {
  userId: string;
  tokenHash: string;
  expiresAt: string;
}) {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO user_sessions (id, user_id, token_hash, expires_at, created_at)
      VALUES (@id, @user_id, @token_hash, @expires_at, @created_at)
    `,
  ).run({
    id: crypto.randomUUID(),
    user_id: input.userId,
    token_hash: input.tokenHash,
    expires_at: input.expiresAt,
    created_at: now,
  });

  db.prepare("UPDATE users SET last_signed_in_at = ? WHERE id = ?").run(now, input.userId);
}

export function deleteUserSessionByTokenHash(tokenHash: string) {
  getDb().prepare("DELETE FROM user_sessions WHERE token_hash = ?").run(tokenHash);
}

export function deleteUserSessionsByUserId(userId: string) {
  return getDb().prepare("DELETE FROM user_sessions WHERE user_id = ?").run(userId).changes;
}

export function deleteExpiredUserSessions() {
  getDb().prepare("DELETE FROM user_sessions WHERE expires_at <= ?").run(new Date().toISOString());
}

const sampleMarker = "[Sample]";

function isoAtDate(dateKey: string, hour: number, minute = 0) {
  return new Date(`${dateKey}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+05:30`).toISOString();
}

function dateKeyFromOffset(offsetFromToday: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetFromToday);
  return date.toISOString().slice(0, 10);
}

function seededId(prefix: string, label: string) {
  return `sample-${prefix}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export function seedSampleMonthData() {
  const db = getDb();
  const now = new Date().toISOString();
  const transaction = db.transaction(() => {
    db.prepare("DELETE FROM review_logs WHERE id LIKE 'sample-review-%'").run();
    db.prepare("DELETE FROM cards WHERE id LIKE 'sample-card-%'").run();
    db.prepare("DELETE FROM pomodoro_sessions WHERE id LIKE 'sample-pomodoro-%'").run();
    db.prepare("DELETE FROM lecture_notes WHERE id LIKE 'sample-note-%'").run();
    db.prepare("DELETE FROM materials WHERE id LIKE 'sample-material-%'").run();
    db.prepare("DELETE FROM course_subjects WHERE id LIKE 'sample-subject-%'").run();

    const studyRows = db.prepare<unknown[], StudyDayRow>("SELECT * FROM study_days").all();
    const updateStudyDay = db.prepare(
      `
        UPDATE study_days
        SET target = @target,
          tasks = @tasks,
          completed = @completed,
          updated_at = @updated_at
        WHERE date = @date
      `,
    );
    const deleteStudyDay = db.prepare("DELETE FROM study_days WHERE date = ?");
    studyRows.forEach((row) => {
      const record = toStudyDayRecord(row);
      const keptTasks = record.tasks.filter((task) => !task.id.startsWith("sample-task-"));
      if (keptTasks.length === 0 && record.tasks.length > 0) {
        deleteStudyDay.run(record.date);
      } else if (keptTasks.length !== record.tasks.length) {
        updateStudyDay.run({
          date: record.date,
          target: keptTasks.map((task) => task.text).join("\n"),
          tasks: JSON.stringify(keptTasks),
          completed: keptTasks.length > 0 && keptTasks.every((task) => task.completed) ? 1 : 0,
          updated_at: now,
        });
      }
    });

    const folderId = seededId("folder", "CA Final Sample Pack");
    db.prepare(
      `
        INSERT INTO folders (id, name, description, created_at)
        VALUES (@id, @name, @description, @created_at)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description
      `,
    ).run({
      id: folderId,
      name: `${sampleMarker} CA Final Sample Pack`,
      description: "One-month demo data for dashboard and analytics testing.",
      created_at: now,
    });

    const materials = [
      {
        id: seededId("material", "Audit Textbook"),
        title: `${sampleMarker} CA Final Audit Textbook`,
        subject: "Audit",
        category: "textbook",
        preview: "Quality control, audit planning, documentation, risk assessment and reporting sample chapters.",
        content:
          "Quality control in auditing requires leadership responsibility, ethical compliance, acceptance and continuance procedures, engagement performance, monitoring, and documentation. Audit planning includes understanding the entity, materiality, risk assessment, internal control testing, audit evidence, and reporting implications.",
        word_count: 35,
      },
      {
        id: seededId("material", "FR Textbook"),
        title: `${sampleMarker} CA Final FR Textbook`,
        subject: "Financial Reporting",
        category: "textbook",
        preview: "Ind AS consolidation, financial instruments, revenue recognition and disclosure sample chapters.",
        content:
          "Financial reporting requires recognition, measurement, presentation, and disclosure under Ind AS. Consolidation focuses on control, goodwill, non-controlling interest, intra-group eliminations, associates, joint arrangements, and disclosure of significant judgements.",
        word_count: 31,
      },
      {
        id: seededId("material", "Audit RTP"),
        title: `${sampleMarker} Audit RTP and Question Bank`,
        subject: "Audit",
        category: "question-bank",
        preview: "Repeated sample questions on SQC 1, audit evidence, documentation and reporting.",
        content:
          "Explain leadership responsibilities under SQC 1. Discuss audit documentation requirements. Analyse auditor responsibility for sufficient appropriate audit evidence. Comment on quality control review requirements before report issuance.",
        word_count: 28,
      },
    ];

    const insertMaterial = db.prepare(
      `
        INSERT INTO materials (
          id, title, subject, category, folder_id, file_name, mime_type, file_path,
          preview, content, word_count, created_at
        )
        VALUES (
          @id, @title, @subject, @category, @folder_id, NULL, NULL, NULL,
          @preview, @content, @word_count, @created_at
        )
      `,
    );
    materials.forEach((material, index) => {
      insertMaterial.run({
        ...material,
        folder_id: folderId,
        created_at: isoAtDate(dateKeyFromOffset(-29 + index), 10),
      });
    });

    const analyses = [
      {
        id: seededId("analysis", "Audit Summary"),
        materialId: materials[0].id,
        kind: "summary",
        title: "Sample audit summary",
        payload: {
          bullets: [
            "SQC 1 is tested heavily because it links firm-wide quality culture with engagement-level review.",
            "Audit documentation should show nature, timing, extent, evidence obtained, and conclusions reached.",
            "Risk assessment connects understanding the entity, internal controls, materiality, and planned procedures.",
          ],
        },
      },
      {
        id: seededId("analysis", "Audit Notes"),
        materialId: materials[0].id,
        kind: "notes",
        title: "Sample audit notes",
        payload: {
          sections: [
            {
              title: "Quality Control Framework",
              bullets: [
                "Leadership must promote an internal culture where quality is essential.",
                "Acceptance and continuance checks protect independence and competence.",
                "Engagement quality control review is completed before report issuance where applicable.",
              ],
            },
            {
              title: "Audit Documentation",
              bullets: [
                "Working papers provide evidence of basis for auditor conclusions.",
                "Documentation must be sufficient for an experienced auditor to understand work performed.",
              ],
            },
          ],
        },
      },
      {
        id: seededId("analysis", "Paper Topics"),
        materialId: materials[2].id,
        kind: "paper-topics",
        title: "Sample repeated topics",
        payload: {
          topics: [
            {
              topic: "SQC 1 leadership responsibility",
              frequency: 6,
              sampleQuestions: [
                "Explain how leadership responsibilities influence audit quality.",
                "Discuss quality control policies for engagement performance.",
              ],
            },
            {
              topic: "Audit documentation",
              frequency: 5,
              sampleQuestions: [
                "What should audit documentation demonstrate?",
                "How does documentation support audit conclusions?",
              ],
            },
            {
              topic: "Sufficient appropriate audit evidence",
              frequency: 4,
              sampleQuestions: [
                "Explain sufficiency and appropriateness of audit evidence.",
              ],
            },
          ],
        },
      },
      {
        id: seededId("analysis", "Paper Insights"),
        materialId: materials[2].id,
        kind: "paper-insights",
        title: "Sample paper insights",
        payload: {
          topics: [
            {
              topic: "SQC 1 leadership responsibility",
              frequency: 6,
              sampleQuestions: ["Explain leadership responsibilities under SQC 1."],
              highlights: [
                {
                  materialId: materials[0].id,
                  materialTitle: materials[0].title,
                  excerpt: "Quality control in auditing requires leadership responsibility and engagement performance.",
                  score: 92,
                  matchingTerms: ["quality", "leadership", "engagement"],
                },
              ],
            },
            {
              topic: "Audit documentation",
              frequency: 5,
              sampleQuestions: ["Discuss audit documentation requirements."],
              highlights: [
                {
                  materialId: materials[0].id,
                  materialTitle: materials[0].title,
                  excerpt: "Audit planning includes understanding the entity, evidence, and reporting implications.",
                  score: 84,
                  matchingTerms: ["documentation", "evidence", "reporting"],
                },
              ],
            },
          ],
        },
      },
    ];
    const insertAnalysis = db.prepare(
      `
        INSERT INTO analyses (id, material_id, kind, title, payload, created_at, updated_at)
        VALUES (@id, @material_id, @kind, @title, @payload, @created_at, @updated_at)
      `,
    );
    analyses.forEach((analysis) => {
      insertAnalysis.run({
        id: analysis.id,
        material_id: analysis.materialId,
        kind: analysis.kind,
        title: analysis.title,
        payload: JSON.stringify(analysis.payload),
        created_at: now,
        updated_at: now,
      });
    });

    const subjectData = [
      {
        id: seededId("subject", "Audit"),
        name: `${sampleMarker} Audit`,
        chapters: [
          ["SQC 1: Quality Control", "difficult", 1, 1, 1, 0],
          ["Audit Documentation", "medium", 1, 1, 0, 0],
          ["Risk Assessment", "difficult", 1, 0, 0, 0],
          ["Audit Evidence", "medium", 1, 1, 1, 1],
        ],
      },
      {
        id: seededId("subject", "Financial Reporting"),
        name: `${sampleMarker} Financial Reporting`,
        chapters: [
          ["Ind AS 110: Consolidation", "difficult", 1, 1, 0, 0],
          ["Financial Instruments", "difficult", 1, 0, 0, 0],
          ["Revenue Recognition", "medium", 1, 1, 1, 0],
          ["Presentation and Disclosure", "easy", 1, 1, 1, 1],
        ],
      },
    ] as const;
    const insertSubject = db.prepare("INSERT INTO course_subjects (id, name, created_at) VALUES (?, ?, ?)");
    const insertChapter = db.prepare(
      `
        INSERT INTO course_chapters (
          id, subject_id, title, difficulty, lecture_done, revision1_done, revision2_done,
          revision3_done, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    );
    subjectData.forEach((subject, subjectIndex) => {
      insertSubject.run(subject.id, subject.name, isoAtDate(dateKeyFromOffset(-28 + subjectIndex), 9));
      subject.chapters.forEach((chapter, chapterIndex) => {
        insertChapter.run(
          seededId("chapter", `${subject.name}-${chapter[0]}`),
          subject.id,
          chapter[0],
          chapter[1],
          chapter[2],
          chapter[3],
          chapter[4],
          chapter[5],
          isoAtDate(dateKeyFromOffset(-27 + chapterIndex), 9),
        );
      });
    });

    const cards = [
      ["audit-quality", materials[0].id, "SQC 1", "Explain leadership responsibilities for quality under SQC 1.", "The firm leadership must establish policies and an internal culture that recognises quality as essential. This includes assigning operational responsibility, ensuring independence and ethical compliance, and making engagement quality a condition for acceptance, performance, and review.", "Leadership responsibility and quality culture under SQC 1.", "S"],
      ["audit-docs", materials[0].id, "Documentation", "What should audit documentation enable an experienced auditor to understand?", "It should enable an experienced auditor with no previous connection to understand the nature, timing and extent of procedures performed, results obtained, evidence gathered, significant matters, conclusions reached, and who performed and reviewed the work.", "Audit documentation requirements.", "A"],
      ["audit-evidence", materials[0].id, "Audit Evidence", "Explain sufficient appropriate audit evidence in a descriptive CA Final answer.", "Sufficiency refers to quantity of evidence and appropriateness refers to relevance and reliability. The auditor designs procedures based on assessed risk, materiality, source reliability, nature of assertion, and whether evidence supports the audit conclusion.", "Sufficiency and appropriateness of evidence.", "A"],
      ["fr-control", materials[1].id, "Consolidation", "How is control assessed under Ind AS 110?", "Control exists when the investor has power over the investee, exposure or rights to variable returns, and ability to use power to affect those returns. All three elements must be evaluated together using facts and circumstances.", "Control model under Ind AS 110.", "B"],
      ["fr-goodwill", materials[1].id, "Consolidation", "Write a structured note on goodwill in consolidation.", "Goodwill is the excess of consideration transferred plus non-controlling interest and fair value of previously held interest over net identifiable assets acquired. It is tested for impairment and is not amortised.", "Goodwill measurement in business combination.", "B"],
      ["fr-revenue", materials[1].id, "Revenue", "What is the core principle of revenue recognition?", "Revenue is recognised to depict transfer of promised goods or services to customers in an amount reflecting consideration expected. The model identifies contract, performance obligations, transaction price, allocation, and recognition when obligations are satisfied.", "Revenue recognition model.", "C"],
    ] as const;
    const insertCard = db.prepare(
      `
        INSERT INTO cards (
          id, material_id, topic, prompt, answer, source_excerpt, origin, rank, due_at,
          interval_days, ease, repetitions, last_reviewed_at, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    );
    cards.forEach((card, index) => {
      const createdAt = isoAtDate(dateKeyFromOffset(-25 + index), 8);
      insertCard.run(
        `sample-card-${card[0]}`,
        card[1],
        card[2],
        `${sampleMarker} ${card[3]}`,
        card[4],
        card[5],
        index % 2 === 0 ? "ai" : "human",
        card[6],
        isoAtDate(dateKeyFromOffset(index % 3 === 0 ? -1 : index % 3), 7),
        Math.max(1, index + 1),
        2.3 + index * 0.08,
        index % 4,
        index > 1 ? isoAtDate(dateKeyFromOffset(-index), 19) : null,
        createdAt,
      );
    });

    const insertReview = db.prepare(
      `
        INSERT INTO review_logs (id, card_id, rating, due_before, due_after, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
    );
    const insertPomodoro = db.prepare(
      `
        INSERT INTO pomodoro_sessions (id, intention, focus_minutes, break_minutes, completed_at)
        VALUES (?, ?, ?, ?, ?)
      `,
    );
    for (let offset = -29; offset <= 0; offset += 1) {
      const dateKey = dateKeyFromOffset(offset);
      const dayIndex = offset + 29;
      const activeDay = dayIndex % 5 !== 1;
      if (activeDay) {
        const sessionCount = dayIndex % 6 === 0 ? 3 : dayIndex % 3 === 0 ? 2 : 1;
        for (let session = 0; session < sessionCount; session += 1) {
          insertPomodoro.run(
            `sample-pomodoro-${dateKey}-${session}`,
            `${sampleMarker} ${session % 2 === 0 ? "Audit revision" : "FR consolidation practice"}`,
            session === 0 ? 25 : session === 1 ? 50 : 25,
            session === 1 ? 10 : 5,
            isoAtDate(dateKey, 18 + session, session * 12),
          );
        }
      }
      const reviewCount = activeDay ? (dayIndex % 4) + 2 : dayIndex % 2;
      for (let review = 0; review < reviewCount; review += 1) {
        const card = cards[(dayIndex + review) % cards.length];
        const dueBefore = isoAtDate(dateKey, 7);
        insertReview.run(
          `sample-review-${dateKey}-${review}`,
          `sample-card-${card[0]}`,
          3 + ((dayIndex + review) % 3),
          dueBefore,
          isoAtDate(dateKeyFromOffset(offset + 2 + (review % 3)), 7),
          isoAtDate(dateKey, 20, review * 5),
        );
      }
    }

    const insertStudyDay = db.prepare(
      `
        INSERT INTO study_days (date, target, studied, tasks, completed, rolled_from_date, updated_at)
        VALUES (@date, @target, @studied, @tasks, @completed, NULL, @updated_at)
        ON CONFLICT(date) DO UPDATE SET
          target = excluded.target,
          tasks = excluded.tasks,
          completed = excluded.completed,
          updated_at = excluded.updated_at
      `,
    );
    for (let offset = -13; offset <= 3; offset += 1) {
      const dateKey = dateKeyFromOffset(offset);
      const existing = db.prepare<unknown[], StudyDayRow>("SELECT * FROM study_days WHERE date = ?").get(dateKey);
      const keptTasks = existing ? toStudyDayRecord(existing).tasks.filter((task) => !task.id.startsWith("sample-task-")) : [];
      const sampleTasks = [
        {
          id: `sample-task-${dateKey}-audit`,
          text: `${sampleMarker} Revise Audit SQC 1 and documentation`,
          completed: offset < -1 || offset === 0,
          carriedFromDate: null,
          priority: "normal" as const,
        },
        {
          id: `sample-task-${dateKey}-fr`,
          text: `${sampleMarker} Solve 2 FR consolidation questions`,
          completed: offset < -4,
          carriedFromDate: offset > 0 ? dateKeyFromOffset(offset - 1) : null,
          priority: offset > 0 ? "important" as const : "normal" as const,
        },
      ];
      const tasks = [...sampleTasks, ...keptTasks];
      insertStudyDay.run({
        date: dateKey,
        target: tasks.map((task) => task.text).join("\n"),
        studied: "",
        tasks: JSON.stringify(tasks),
        completed: tasks.length > 0 && tasks.every((task) => task.completed) ? 1 : 0,
        updated_at: now,
      });
    }

    db.prepare(
      `
        INSERT INTO lecture_notes (
          id, title, folder_id, material_id, drive_url, file_name, mime_type,
          local_path, preview, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
      `,
    ).run(
      seededId("note", "Audit Lecture Notes"),
      `${sampleMarker} Audit lecture notes`,
      folderId,
      materials[0].id,
      "https://drive.google.com/drive/folders/sample-study-os",
      "audit_sample_notes.pdf",
      "application/pdf",
      "Sample lecture notes linked to a Google Drive folder.",
      isoAtDate(dateKeyFromOffset(-8), 16),
    );
  });

  transaction();

  return {
    ok: true,
    days: 30,
    materials: 3,
    cards: 6,
    subjects: 2,
  };
}

export function seedSampleStabilityData() {
  seedSampleMonthData();

  const db = getDb();
  const now = new Date().toISOString();
  const transaction = db.transaction(() => {
    db.prepare("DELETE FROM review_logs WHERE id LIKE 'stress-review-%'").run();
    db.prepare("DELETE FROM cards WHERE id LIKE 'stress-card-%'").run();
    db.prepare("DELETE FROM pomodoro_sessions WHERE id LIKE 'stress-pomodoro-%'").run();
    db.prepare("DELETE FROM lecture_notes WHERE id LIKE 'stress-note-%'").run();
    db.prepare("DELETE FROM analyses WHERE id LIKE 'stress-analysis-%'").run();
    db.prepare("DELETE FROM materials WHERE id LIKE 'stress-material-%'").run();
    db.prepare("DELETE FROM course_subjects WHERE id LIKE 'stress-subject-%'").run();

    const studyRows = db.prepare<unknown[], StudyDayRow>("SELECT * FROM study_days").all();
    const updateStudyDay = db.prepare(
      `
        UPDATE study_days
        SET target = @target,
          tasks = @tasks,
          completed = @completed,
          updated_at = @updated_at
        WHERE date = @date
      `,
    );
    studyRows.forEach((row) => {
      const record = toStudyDayRecord(row);
      const keptTasks = record.tasks.filter((task) => !task.id.startsWith("stress-task-"));
      if (keptTasks.length !== record.tasks.length) {
        updateStudyDay.run({
          date: record.date,
          target: keptTasks.map((task) => task.text).join("\n"),
          tasks: JSON.stringify(keptTasks),
          completed: keptTasks.length > 0 && keptTasks.every((task) => task.completed) ? 1 : 0,
          updated_at: now,
        });
      }
    });

    const folderId = seededId("folder", "CA Final Stability Pack");
    db.prepare(
      `
        INSERT INTO folders (id, name, description, created_at)
        VALUES (@id, @name, @description, @created_at)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description
      `,
    ).run({
      id: folderId,
      name: `${sampleMarker} CA Final Stability Pack`,
      description: "Larger stress-test dataset for charts, queues, streaks, calendar tasks and course progress.",
      created_at: now,
    });

    const stressMaterials = [
      ["stress-material-afm", `${sampleMarker} AFM Strategic Financial Management`, "AFM", "textbook", "Portfolio theory, derivatives, forex exposure, mergers, valuation and risk management."],
      ["stress-material-dt", `${sampleMarker} Direct Tax Laws`, "Direct Tax", "textbook", "Assessment, residential status, capital gains, business income, deductions, MAT and international taxation."],
      ["stress-material-idt", `${sampleMarker} Indirect Tax Laws`, "Indirect Tax", "textbook", "GST levy, input tax credit, time and value of supply, registration, returns and customs."],
      ["stress-material-scmpe", `${sampleMarker} SCMPE Case Digest`, "SCMPE", "textbook", "Performance evaluation, transfer pricing, decision making, pricing strategy and case analysis."],
      ["stress-material-mtp", `${sampleMarker} MTP/RTP Combined Papers`, "All Subjects", "past-paper", "Mixed exam trend questions across Audit, FR, AFM, DT, IDT and SCMPE."],
    ] as const;
    const insertMaterial = db.prepare(
      `
        INSERT INTO materials (
          id, title, subject, category, folder_id, file_name, mime_type, file_path,
          preview, content, word_count, created_at
        )
        VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?)
      `,
    );
    stressMaterials.forEach((material, index) => {
      insertMaterial.run(
        material[0],
        material[1],
        material[2],
        material[3],
        folderId,
        material[4],
        `${material[4]} This sample material is intentionally concise but repeated across analytics to test the app.`,
        48 + index * 7,
        isoAtDate(dateKeyFromOffset(-86 + index), 10),
      );
    });

    const subjectData = [
      {
        id: "stress-subject-afm",
        name: `${sampleMarker} AFM`,
        chapters: ["Portfolio Management", "Security Valuation", "Derivatives", "Forex Risk", "Mergers and Acquisitions", "International Finance"],
      },
      {
        id: "stress-subject-dt",
        name: `${sampleMarker} Direct Tax`,
        chapters: ["Residential Status", "Capital Gains", "Business Income", "Assessment Procedure", "MAT and AMT", "International Taxation"],
      },
      {
        id: "stress-subject-idt",
        name: `${sampleMarker} Indirect Tax`,
        chapters: ["GST Levy", "Input Tax Credit", "Time of Supply", "Value of Supply", "Returns", "Customs"],
      },
      {
        id: "stress-subject-scmpe",
        name: `${sampleMarker} SCMPE`,
        chapters: ["Decision Making", "Transfer Pricing", "Performance Evaluation", "Pricing Strategy", "Budgetary Control", "Case Study Writing"],
      },
    ];
    const insertSubject = db.prepare("INSERT INTO course_subjects (id, name, created_at) VALUES (?, ?, ?)");
    const insertChapter = db.prepare(
      `
        INSERT INTO course_chapters (
          id, subject_id, title, difficulty, lecture_done, revision1_done, revision2_done,
          revision3_done, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    );
    const difficulties = ["easy", "medium", "difficult"] as const;
    subjectData.forEach((subject, subjectIndex) => {
      insertSubject.run(subject.id, subject.name, isoAtDate(dateKeyFromOffset(-80 + subjectIndex), 9));
      subject.chapters.forEach((chapter, chapterIndex) => {
        const doneSeed = subjectIndex * 3 + chapterIndex;
        insertChapter.run(
          `stress-chapter-${subject.id}-${chapterIndex}`,
          subject.id,
          chapter,
          difficulties[doneSeed % difficulties.length],
          doneSeed % 5 !== 1 ? 1 : 0,
          doneSeed % 4 !== 1 ? 1 : 0,
          doneSeed % 3 === 0 ? 1 : 0,
          doneSeed % 7 === 0 ? 1 : 0,
          isoAtDate(dateKeyFromOffset(-78 + subjectIndex + chapterIndex), 9),
        );
      });
    });

    const topics = [
      ["afm-portfolio", "stress-material-afm", "Portfolio", "Explain risk-return trade-off and portfolio diversification.", "Portfolio diversification reduces unsystematic risk by combining securities with less-than-perfect correlation. The answer should link expected return, standard deviation, beta, systematic risk and investor objective.", "Portfolio risk and diversification.", "A"],
      ["afm-forex", "stress-material-afm", "Forex", "Write a note on transaction exposure management.", "Transaction exposure is managed through forwards, money market hedge, options and natural hedging. The decision depends on certainty of cash flows, premium cost, rate expectations and risk appetite.", "Forex exposure management.", "B"],
      ["dt-capital-gains", "stress-material-dt", "Capital Gains", "Explain computation structure for capital gains.", "Capital gains computation starts with full value of consideration, reduces transfer expenses and indexed/acquisition cost where applicable, then applies exemptions and rate provisions based on asset type and holding period.", "Capital gains computation.", "S"],
      ["dt-mat", "stress-material-dt", "MAT", "Describe book profit adjustments under MAT.", "Book profit begins with net profit as per statement of profit and loss and is adjusted for specified additions and deductions such as income tax, provisions, exempt income and brought forward loss or depreciation as permitted.", "MAT book profit adjustments.", "A"],
      ["idt-itc", "stress-material-idt", "ITC", "Explain conditions for availing input tax credit.", "ITC requires possession of tax invoice, receipt of goods or services, tax actually paid to government and return furnished. Blocked credits, time limit and reversal rules must also be considered.", "Input tax credit conditions.", "S"],
      ["idt-supply", "stress-material-idt", "Supply", "What is the scope of supply under GST?", "Supply includes sale, transfer, barter, exchange, licence, rental, lease or disposal made for consideration in course or furtherance of business, along with specified deemed supplies.", "Scope of supply under GST.", "B"],
      ["scmpe-tp", "stress-material-scmpe", "Transfer Pricing", "Discuss transfer pricing methods in responsibility accounting.", "Transfer price may be market-based, cost-based, negotiated or dual. The best method aligns divisional autonomy with goal congruence and avoids dysfunctional decisions.", "Transfer pricing methods.", "A"],
      ["scmpe-performance", "stress-material-scmpe", "Performance", "Explain financial and non-financial performance indicators.", "Balanced performance evaluation uses financial indicators such as ROI and RI along with non-financial indicators such as quality, cycle time, customer satisfaction and innovation.", "Performance evaluation indicators.", "C"],
      ["audit-reporting", "sample-material-audit-textbook", "Reporting", "Explain emphasis of matter versus key audit matter.", "Emphasis of matter highlights a matter appropriately presented or disclosed that is fundamental to users' understanding, while key audit matters are selected from matters communicated with governance as most significant in the audit.", "Audit reporting distinction.", "A"],
      ["fr-instruments", "sample-material-fr-textbook", "Financial Instruments", "Explain classification of financial assets.", "Classification depends on business model and contractual cash flow characteristics. Categories include amortised cost, FVOCI and FVTPL, subject to SPPI test and management objective.", "Financial asset classification.", "B"],
      ["audit-independence", "sample-material-audit-textbook", "Ethics", "Write a note on auditor independence safeguards.", "Independence safeguards address self-interest, self-review, advocacy, familiarity and intimidation threats through rotation, review, disclosure, refusal of engagement or removal of conflict.", "Independence safeguards.", "S"],
      ["fr-disclosures", "sample-material-fr-textbook", "Disclosure", "Why are disclosures critical in financial reporting?", "Disclosures help users understand judgements, estimates, risk exposure, accounting policies and uncertainties that cannot be understood from primary statements alone.", "Disclosure objectives.", "C"],
    ] as const;
    const insertCard = db.prepare(
      `
        INSERT INTO cards (
          id, material_id, topic, prompt, answer, source_excerpt, origin, rank, due_at,
          interval_days, ease, repetitions, last_reviewed_at, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    );
    topics.forEach((card, index) => {
      insertCard.run(
        `stress-card-${card[0]}`,
        card[1],
        card[2],
        `${sampleMarker} ${card[3]}`,
        card[4],
        card[5],
        index % 3 === 0 ? "ai" : "human",
        card[6],
        isoAtDate(dateKeyFromOffset(index % 4 === 0 ? -1 : index % 5), 7),
        1 + (index % 8),
        2.1 + (index % 6) * 0.12,
        index % 5,
        isoAtDate(dateKeyFromOffset(-2 - index), 20),
        isoAtDate(dateKeyFromOffset(-72 + index), 8),
      );
    });

    const allCardIds = [
      ...topics.map((card) => `stress-card-${card[0]}`),
      "sample-card-audit-quality",
      "sample-card-audit-docs",
      "sample-card-audit-evidence",
      "sample-card-fr-control",
      "sample-card-fr-goodwill",
      "sample-card-fr-revenue",
    ];
    const insertReview = db.prepare(
      `
        INSERT INTO review_logs (id, card_id, rating, due_before, due_after, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
    );
    const insertPomodoro = db.prepare(
      `
        INSERT INTO pomodoro_sessions (id, intention, focus_minutes, break_minutes, completed_at)
        VALUES (?, ?, ?, ?, ?)
      `,
    );
    const intentions = ["Audit revision", "FR consolidation", "DT questions", "IDT ITC drill", "AFM numericals", "SCMPE case writing"];
    for (let offset = -89; offset <= 14; offset += 1) {
      const dateKey = dateKeyFromOffset(offset);
      const dayIndex = offset + 89;
      const isActive = dayIndex % 6 !== 2 && dayIndex % 11 !== 5;
      if (isActive && offset <= 0) {
        const sessionCount = dayIndex % 9 === 0 ? 4 : dayIndex % 4 === 0 ? 3 : dayIndex % 3 === 0 ? 2 : 1;
        for (let session = 0; session < sessionCount; session += 1) {
          const focus = session === 0 ? 25 : session === 1 ? 50 : session === 2 ? 35 : 90;
          insertPomodoro.run(
            `stress-pomodoro-${dateKey}-${session}`,
            `${sampleMarker} ${intentions[(dayIndex + session) % intentions.length]}`,
            focus,
            focus >= 50 ? 10 : 5,
            isoAtDate(dateKey, 6 + ((dayIndex + session * 3) % 15), (session * 11) % 60),
          );
        }
      }

      if (offset <= 0) {
        const reviewCount = isActive ? 3 + (dayIndex % 7) : dayIndex % 3;
        for (let review = 0; review < reviewCount; review += 1) {
          const cardId = allCardIds[(dayIndex + review) % allCardIds.length];
          insertReview.run(
            `stress-review-${dateKey}-${review}`,
            cardId,
            2 + ((dayIndex + review) % 4),
            isoAtDate(dateKey, 7),
            isoAtDate(dateKeyFromOffset(offset + 1 + (review % 5)), 7),
            isoAtDate(dateKey, 19 + (review % 4), (review * 7) % 60),
          );
        }
      }
    }

    const insertStudyDay = db.prepare(
      `
        INSERT INTO study_days (date, target, studied, tasks, completed, rolled_from_date, updated_at)
        VALUES (@date, @target, '', @tasks, @completed, @rolled_from_date, @updated_at)
        ON CONFLICT(date) DO UPDATE SET
          target = excluded.target,
          tasks = excluded.tasks,
          completed = excluded.completed,
          rolled_from_date = COALESCE(excluded.rolled_from_date, study_days.rolled_from_date),
          updated_at = excluded.updated_at
      `,
    );
    for (let offset = -45; offset <= 14; offset += 1) {
      const dateKey = dateKeyFromOffset(offset);
      const existing = db.prepare<unknown[], StudyDayRow>("SELECT * FROM study_days WHERE date = ?").get(dateKey);
      const keptTasks = existing ? toStudyDayRecord(existing).tasks.filter((task) => !task.id.startsWith("stress-task-")) : [];
      const sampleTasks = [
        {
          id: `stress-task-${dateKey}-cards`,
          text: `${sampleMarker} Clear ${12 + (offset + 45) % 18} review cards`,
          completed: offset < -2,
          carriedFromDate: null,
          priority: "normal" as const,
        },
        {
          id: `stress-task-${dateKey}-chapter`,
          text: `${sampleMarker} Complete one difficult chapter checkpoint`,
          completed: offset < -9 || offset === 0,
          carriedFromDate: offset > 0 ? dateKeyFromOffset(offset - 1) : null,
          priority: offset > 0 ? "important" as const : "normal" as const,
        },
        {
          id: `stress-task-${dateKey}-writing`,
          text: `${sampleMarker} Write one descriptive CA Final answer`,
          completed: offset < -18,
          carriedFromDate: null,
          priority: "normal" as const,
        },
      ];
      const tasks = [...sampleTasks, ...keptTasks];
      insertStudyDay.run({
        date: dateKey,
        target: tasks.map((task) => task.text).join("\n"),
        tasks: JSON.stringify(tasks),
        completed: tasks.length > 0 && tasks.every((task) => task.completed) ? 1 : 0,
        rolled_from_date: offset > 0 ? dateKeyFromOffset(offset - 1) : null,
        updated_at: now,
      });
    }

    const insertAnalysis = db.prepare(
      `
        INSERT INTO analyses (id, material_id, kind, title, payload, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    );
    insertAnalysis.run(
      "stress-analysis-mtp-topics",
      "stress-material-mtp",
      "paper-insights",
      "Stress sample topic map",
      JSON.stringify({
        topics: [
          {
            topic: "Input tax credit restrictions",
            frequency: 9,
            sampleQuestions: ["Discuss blocked credits and reversal of ITC."],
            highlights: [
              {
                materialId: "stress-material-idt",
                materialTitle: `${sampleMarker} Indirect Tax Laws`,
                excerpt: "ITC requires invoice, receipt of goods or services, tax payment and return filing.",
                score: 94,
                matchingTerms: ["ITC", "blocked credits", "reversal"],
              },
            ],
          },
          {
            topic: "Capital gains exemptions",
            frequency: 8,
            sampleQuestions: ["Compute capital gains after applying exemption provisions."],
            highlights: [
              {
                materialId: "stress-material-dt",
                materialTitle: `${sampleMarker} Direct Tax Laws`,
                excerpt: "Capital gains computation reduces transfer expenses and indexed cost before applying exemptions.",
                score: 89,
                matchingTerms: ["capital gains", "exemptions", "indexation"],
              },
            ],
          },
        ],
      }),
      now,
      now,
    );

    const insertNote = db.prepare(
      `
        INSERT INTO lecture_notes (
          id, title, folder_id, material_id, drive_url, file_name, mime_type,
          local_path, preview, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
      `,
    );
    ["AFM revision notes", "DT amendment notes", "IDT chart book", "SCMPE case templates"].forEach((title, index) => {
      insertNote.run(
        `stress-note-${index}`,
        `${sampleMarker} ${title}`,
        folderId,
        stressMaterials[index]?.[0] ?? null,
        "https://drive.google.com/drive/folders/sample-stability-pack",
        `${title.toLowerCase().replaceAll(" ", "_")}.pdf`,
        "application/pdf",
        `Sample ${title.toLowerCase()} for notes and Drive-link testing.`,
        isoAtDate(dateKeyFromOffset(-30 + index), 15),
      );
    });
  });

  transaction();

  return {
    ok: true,
    days: 90,
    materials: 8,
    cards: 18,
    subjects: 6,
  };
}
