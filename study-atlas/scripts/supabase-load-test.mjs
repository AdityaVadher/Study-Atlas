import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const envFiles = [
  path.join(root, ".env.local"),
  path.join(root, ".env"),
  path.join(root, "../../study-atlas.local.env.backup"),
];

for (const file of envFiles) {
  if (!existsSync(file)) continue;
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    const rawValue = trimmed.slice(index + 1).trim();
    const value = rawValue.replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function env(name) {
  return process.env[name]?.trim() ?? "";
}

const url = env("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") || env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY");

if (!url || !anonKey || !serviceKey) {
  console.error("Missing Supabase URL, anon key, or service-role key.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const anon = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const password = `StudyAtlas-${runId}!`;
const userCount = Number(process.env.LOAD_TEST_USERS || 10);
const signInCount = Number(process.env.LOAD_TEST_SIGNINS || 15);

function uuid() {
  return crypto.randomUUID();
}

function isoDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

function dateDaysAgo(days) {
  return isoDaysAgo(days).slice(0, 10);
}

function textFor(userIndex, materialIndex) {
  return [
    `Study Atlas load test material ${materialIndex} for learner ${userIndex}.`,
    "Accounting standards, biology diagrams, economics revision, and spaced repetition are cross-linked for dashboard testing.",
    "This text is intentionally long enough to create summaries, notes, cards, topic insights, and searchable previews.",
    "Repeated chapters include financial reporting, cell biology, macroeconomics, and law revision workflows.",
  ].join(" ");
}

async function time(label, fn) {
  const start = performance.now();
  const result = await fn();
  return { label, ms: Math.round(performance.now() - start), result };
}

async function insertRows(table, rows) {
  if (!rows.length) return 0;
  const { error } = await admin.from(table).insert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
  return rows.length;
}

async function insertStudyDays(rows) {
  if (!rows.length) return 0;
  const { error } = await admin.from("study_days").insert(rows);

  if (!error) return rows.length;

  if (error.code !== "PGRST205" && !error.message?.includes("study_days")) {
    throw new Error(`study_days: ${error.message}`);
  }

  const settingsRows = rows.map((row) => ({
    user_id: row.user_id,
    key: `studyDay:${row.date}`,
    value: {
      date: row.date,
      target: row.target,
      studied: row.studied,
      completed: row.completed,
      tasks: row.tasks,
      rolledFromDate: row.rolled_from_date,
      updatedAt: row.updated_at,
    },
    updated_at: row.updated_at,
  }));
  await insertRows("app_settings", settingsRows);
  return rows.length;
}

async function createUser(index) {
  const email = `loadtest+${runId}.${String(index).padStart(2, "0")}@studyatlas.online`;
  const name = `Load Test ${String(index).padStart(2, "0")}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });

  if (error || !data.user) {
    throw new Error(`create user ${email}: ${error?.message ?? "missing user"}`);
  }

  await insertRows("profiles", [{
    id: data.user.id,
    email,
    name,
    created_at: data.user.created_at,
    last_signed_in_at: new Date().toISOString(),
  }]);

  return { id: data.user.id, email, name };
}

async function seedUser(user, index) {
  const folders = Array.from({ length: 3 }, (_, i) => ({
    id: uuid(),
    user_id: user.id,
    name: ["Financial Reporting", "Biology", "Economics"][i],
    description: `Load-test folder ${i + 1}`,
    created_at: isoDaysAgo(30 - i),
  }));

  const materials = Array.from({ length: 8 }, (_, i) => {
    const content = textFor(index, i + 1);
    return {
      id: uuid(),
      user_id: user.id,
      title: `Month Test Book ${i + 1}`,
      subject: folders[i % folders.length].name,
      category: i % 3 === 0 ? "past-paper" : i % 3 === 1 ? "question-bank" : "textbook",
      folder_id: folders[i % folders.length].id,
      file_name: `month-test-${i + 1}.pdf`,
      mime_type: "application/pdf",
      file_path: null,
      preview: content.slice(0, 180),
      content,
      word_count: content.split(/\s+/).length,
      created_at: isoDaysAgo(29 - i),
    };
  });

  const analyses = materials.flatMap((material, i) => ([
    {
      id: uuid(),
      material_id: material.id,
      kind: "summary",
      title: `${material.title} summary`,
      payload: { bullets: [`Core idea ${i + 1}`, "Revision focus", "Exam signal"] },
      created_at: material.created_at,
      updated_at: material.created_at,
    },
    {
      id: uuid(),
      material_id: material.id,
      kind: "notes",
      title: `${material.title} notes`,
      payload: {
        sections: [
          { title: "Concepts", bullets: ["Definition", "Application", "Exception"] },
          { title: "Revision", bullets: ["Active recall", "Past paper link"] },
        ],
      },
      created_at: material.created_at,
      updated_at: material.created_at,
    },
    {
      id: uuid(),
      material_id: material.id,
      kind: "paper-insights",
      title: `${material.title} topic map`,
      payload: {
        topics: [
          {
            topic: material.subject,
            frequency: 2 + (i % 4),
            sampleQuestions: [`Explain ${material.subject} load-test topic ${i + 1}.`],
            highlights: [],
          },
        ],
      },
      created_at: material.created_at,
      updated_at: material.created_at,
    },
  ]));

  const cards = materials.flatMap((material, materialIndex) =>
    Array.from({ length: 6 }, (_, cardIndex) => ({
      id: uuid(),
      material_id: material.id,
      topic: `${material.subject} topic ${cardIndex + 1}`,
      prompt: `What is the key point ${cardIndex + 1} from ${material.title}?`,
      answer: `The key point links ${material.subject} to spaced revision and exam recall.`,
      source_excerpt: material.preview,
      origin: cardIndex % 2 === 0 ? "ai" : "human",
      rank: ["N", "S", "A", "B", "C"][(cardIndex + materialIndex) % 5],
      due_at: isoDaysAgo(cardIndex % 5),
      interval_days: cardIndex,
      ease: 2.2 + (cardIndex % 3) * 0.15,
      repetitions: cardIndex % 4,
      last_reviewed_at: cardIndex % 3 === 0 ? isoDaysAgo(cardIndex + 1) : null,
      created_at: isoDaysAgo(28 - materialIndex),
    })),
  );

  const reviewLogs = cards.slice(0, 24).map((card, i) => ({
    id: uuid(),
    card_id: card.id,
    rating: 3 + (i % 3),
    due_before: isoDaysAgo(20 - (i % 20)),
    due_after: isoDaysAgo(18 - (i % 18)),
    created_at: isoDaysAgo(i % 30),
  }));

  const subjects = Array.from({ length: 5 }, (_, i) => ({
    id: uuid(),
    user_id: user.id,
    name: ["FR", "Biology", "Economics", "Law", "Quant"][i],
    created_at: isoDaysAgo(25 - i),
  }));
  const chapters = subjects.flatMap((subject, subjectIndex) =>
    Array.from({ length: 5 }, (_, chapterIndex) => ({
      id: uuid(),
      subject_id: subject.id,
      title: `Chapter ${chapterIndex + 1}`,
      difficulty: ["easy", "medium", "difficult"][(chapterIndex + subjectIndex) % 3],
      lecture_done: chapterIndex % 2 === 0,
      revision1_done: chapterIndex % 3 !== 0,
      revision2_done: chapterIndex % 4 === 0,
      revision3_done: chapterIndex % 5 === 0,
      created_at: isoDaysAgo(24 - chapterIndex),
    })),
  );

  const studyDays = Array.from({ length: 30 }, (_, i) => ({
    user_id: user.id,
    date: dateDaysAgo(29 - i),
    target: `Complete load-test revision block ${i + 1}`,
    studied: "",
    tasks: [
      {
        id: uuid(),
        text: `Review cards batch ${i + 1}`,
        completed: i % 3 !== 0,
        carriedFromDate: null,
        priority: i % 5 === 0 ? "important" : "normal",
      },
    ],
    completed: i % 3 !== 0,
    rolled_from_date: null,
    updated_at: isoDaysAgo(29 - i),
  }));

  const pomodoros = Array.from({ length: 30 }, (_, i) => ({
    id: uuid(),
    user_id: user.id,
    intention: `Load-test focus session ${i + 1}`,
    focus_minutes: 25 + (i % 3) * 5,
    break_minutes: 5,
    completed_at: isoDaysAgo(29 - i),
  }));

  const lectureNotes = materials.slice(0, 3).map((material, i) => ({
    id: uuid(),
    user_id: user.id,
    title: `Lecture note ${i + 1}`,
    folder_id: folders[i % folders.length].id,
    material_id: material.id,
    drive_url: null,
    file_name: null,
    mime_type: null,
    local_path: null,
    preview: `Load-test lecture note linked to ${material.title}.`,
    created_at: isoDaysAgo(20 - i),
  }));

  await insertRows("folders", folders);
  await insertRows("materials", materials);
  await insertRows("analyses", analyses);
  await insertRows("cards", cards);
  await insertRows("review_logs", reviewLogs);
  await insertRows("course_subjects", subjects);
  await insertRows("course_chapters", chapters);
  await insertStudyDays(studyDays);
  await insertRows("pomodoro_sessions", pomodoros);
  await insertRows("lecture_notes", lectureNotes);
  await insertRows("app_settings", [
    { user_id: user.id, key: "dailyFocusMinutes", value: 120, updated_at: new Date().toISOString() },
    { user_id: user.id, key: "weeklyReviewTarget", value: 25, updated_at: new Date().toISOString() },
    { user_id: user.id, key: "weeklyPomodoroTarget", value: 10, updated_at: new Date().toISOString() },
    { user_id: user.id, key: "storageProvider", value: "google-drive", updated_at: new Date().toISOString() },
  ]);

  return {
    folders: folders.length,
    materials: materials.length,
    analyses: analyses.length,
    cards: cards.length,
    reviewLogs: reviewLogs.length,
    subjects: subjects.length,
    chapters: chapters.length,
    studyDays: studyDays.length,
    pomodoros: pomodoros.length,
    lectureNotes: lectureNotes.length,
  };
}

const created = [];
const timings = [];

timings.push(await time(`create ${userCount} users`, async () => {
  for (let i = 1; i <= userCount; i += 1) {
    created.push(await createUser(i));
  }
  return created.length;
}));

timings.push(await time("seed one month per user", async () => {
  const totals = {};
  for (let i = 0; i < created.length; i += 1) {
    const seeded = await seedUser(created[i], i + 1);
    for (const [key, value] of Object.entries(seeded)) {
      totals[key] = (totals[key] ?? 0) + value;
    }
  }
  return totals;
}));

timings.push(await time(`${signInCount} password sign-ins`, async () => {
  for (let i = 0; i < signInCount; i += 1) {
    const user = created[i % created.length];
    const { error } = await anon.auth.signInWithPassword({ email: user.email, password });
    if (error) throw new Error(`sign in ${user.email}: ${error.message}`);
    await anon.auth.signOut();
  }
  return signInCount;
}));

timings.push(await time("representative dashboard queries", async () => {
  const sample = created[0];
  const [materials, cards, days, settingsDays, subjects] = await Promise.all([
    admin.from("materials").select("id", { count: "exact", head: true }).eq("user_id", sample.id),
    admin.from("cards").select("id,materials!inner(user_id)", { count: "exact", head: true }).eq("materials.user_id", sample.id),
    admin.from("study_days").select("date", { count: "exact", head: true }).eq("user_id", sample.id),
    admin.from("app_settings").select("key", { count: "exact", head: true }).eq("user_id", sample.id).like("key", "studyDay:%"),
    admin.from("course_subjects").select("id", { count: "exact", head: true }).eq("user_id", sample.id),
  ]);
  for (const response of [materials, cards, settingsDays, subjects]) {
    if (response.error) throw new Error(response.error.message);
  }
  return {
    materials: materials.count,
    cards: cards.count,
    studyDays: days.count ?? settingsDays.count,
    subjects: subjects.count,
  };
}));

console.log(JSON.stringify({
  runId,
  users: created.map((user) => ({ id: user.id, email: user.email })),
  testPassword: password,
  timings: timings.map(({ label, ms, result }) => ({ label, ms, result })),
}, null, 2));
