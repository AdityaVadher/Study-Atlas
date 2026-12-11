import { createClient } from "@supabase/supabase-js";
import { PDFParse } from "pdf-parse";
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
const targetEmail = env("SEED_USER_EMAIL");
const password = env("SEED_USER_PASSWORD") || `StudyAtlas-Year-${runId}!`;
const shouldCreateUser = !targetEmail;
const email = targetEmail || `yeartest+${runId}@studyatlas.online`;
const name = targetEmail ? "Year Test Seed" : `Year Test ${runId}`;

const caFinalSources = [
  {
    subject: "Financial Reporting",
    title: "ICAI CA Final FR - Introduction to Indian Accounting Standards",
    category: "textbook",
    pdfUrl: "https://resource.cdn.icai.org/87811bos-280825-final-ch1.pdf",
    sourcePage: "https://boslive.icai.org/sm_chapter_details.php?m_id=168&p_id=148",
  },
  {
    subject: "Advanced Financial Management",
    title: "ICAI CA Final AFM - Financial Policy and Corporate Strategy",
    category: "textbook",
    pdfUrl: "https://resource.cdn.icai.org/87842bos-aps2163-ch1.pdf",
    sourcePage: "https://boslive.icai.org/sm_chapter_details.php?m_id=173&p_id=149",
  },
  {
    subject: "Advanced Auditing",
    title: "ICAI CA Final Audit - Quality Control",
    category: "textbook",
    pdfUrl: "https://resource.cdn.icai.org/87904bos-aps2168-ch1.pdf",
    sourcePage: "https://www.icai.org/post/sm-final-p3-may2026",
  },
  {
    subject: "Direct Tax Laws",
    title: "ICAI CA Final DT - Basic Concepts",
    category: "textbook",
    pdfUrl: "https://resource.cdn.icai.org/88211bos-aps2299-m1-ch1.pdf",
    sourcePage: "https://boslive.icai.org/sm_chapter_details.php?m_id=186&p_id=157",
  },
  {
    subject: "Indirect Tax Laws",
    title: "ICAI CA Final IDT - Supply under GST",
    category: "textbook",
    pdfUrl: "https://resource.cdn.icai.org/87619bos-aps2102-p5u1.pdf",
    sourcePage: "https://boslive.icai.org/sm_chapter_details.php?m_id=157&p_id=142",
  },
  {
    subject: "Integrated Business Solutions",
    title: "ICAI CA Final IBS - Case Study Digest Volume II",
    category: "case-study",
    pdfUrl: "https://resource.cdn.icai.org/86797bos-aps1317-ibs-csd-vol-2.pdf",
    sourcePage: "https://www.icai.org/post/19442",
  },
];

const syntheticSubjects = [
  "Financial Reporting",
  "Advanced Financial Management",
  "Advanced Auditing",
  "Direct Tax Laws",
  "Indirect Tax Laws",
  "Integrated Business Solutions",
];

const chapterNames = {
  "Financial Reporting": [
    "Indian Accounting Standards",
    "Conceptual Framework",
    "Presentation of Financial Statements",
    "Assets and Impairment",
    "Consolidation",
    "Financial Instruments",
    "Business Combinations",
    "Disclosure and Analysis",
  ],
  "Advanced Financial Management": [
    "Corporate Strategy",
    "Risk Management",
    "Capital Budgeting",
    "Security Analysis",
    "Portfolio Management",
    "Derivatives",
    "Forex Exposure",
    "Business Valuation",
  ],
  "Advanced Auditing": [
    "Quality Control",
    "Audit Planning",
    "Internal Control",
    "Audit Evidence",
    "Reporting",
    "Group Audits",
    "Bank Audits",
    "Professional Ethics",
  ],
  "Direct Tax Laws": [
    "Basic Concepts",
    "Exempt Income",
    "Business Income",
    "Capital Gains",
    "Set Off and Losses",
    "Deductions",
    "Tax Audit",
    "International Taxation",
  ],
  "Indirect Tax Laws": [
    "Supply under GST",
    "Charge of GST",
    "Place of Supply",
    "Exemptions",
    "Time of Supply",
    "Value of Supply",
    "Input Tax Credit",
    "Customs Law",
  ],
  "Integrated Business Solutions": [
    "Case Study Method",
    "Strategic Analysis",
    "Governance",
    "Risk and Controls",
    "Finance Integration",
    "Tax Implications",
    "Audit Lens",
    "Decision Writing",
  ],
};

function uuid() {
  return crypto.randomUUID();
}

function isoDaysAgo(days, hour = 12) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function dateDaysAgo(days) {
  return isoDaysAgo(days).slice(0, 10);
}

function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

function cleanFileName(url) {
  return decodeURIComponent(new URL(url).pathname.split("/").pop() || "icai-ca-final.pdf");
}

function sampleSentences(text, count = 6) {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 50 && sentence.length < 260);

  return sentences.slice(0, count);
}

async function fetchPdfText(source) {
  const response = await fetch(source.pdfUrl);
  if (!response.ok) {
    throw new Error(`PDF fetch failed for ${source.title}: ${response.status}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const parser = new PDFParse({ data: bytes });

  try {
    const result = await parser.getText({ pageJoiner: "\n\n" });
    const extracted = result.text.replace(/\s+/g, " ").trim();
    const fallback = `${source.title}. ICAI CA Final study material for ${source.subject}. This seeded material exists to test notes, flashcards, search, folders, and analytics.`;
    return (extracted || fallback).slice(0, 18000);
  } finally {
    await parser.destroy();
  }
}

async function getOrCreateUser() {
  if (shouldCreateUser) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });

    if (error || !data.user) {
      throw new Error(`create user ${email}: ${error?.message ?? "missing user"}`);
    }

    await admin.from("profiles").upsert({
      id: data.user.id,
      email,
      name,
      created_at: data.user.created_at,
      last_signed_in_at: new Date().toISOString(),
    }, { onConflict: "id" });

    return { id: data.user.id, email, name, created: true };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id,email,name")
    .eq("email", email)
    .maybeSingle();

  if (profileError) {
    throw new Error(profileError.message);
  }

  if (profile?.id) {
    return { id: profile.id, email, name: profile.name ?? name, created: false };
  }

  const { data, error } = await admin.auth.admin.listUsers();
  if (error) throw new Error(error.message);

  const user = data.users.find((entry) => entry.email?.toLowerCase() === email.toLowerCase());
  if (!user) {
    throw new Error(`No existing Supabase user found for SEED_USER_EMAIL=${email}`);
  }

  await admin.from("profiles").upsert({
    id: user.id,
    email,
    name,
    created_at: user.created_at,
    last_signed_in_at: new Date().toISOString(),
  }, { onConflict: "id" });

  return { id: user.id, email, name, created: false };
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

  return upsertRows("app_settings", settingsRows, "user_id,key");
}

async function upsertRows(table, rows, onConflict) {
  if (!rows.length) return 0;
  const { error } = await admin.from(table).upsert(rows, { onConflict });
  if (error) throw new Error(`${table}: ${error.message}`);
  return rows.length;
}

function buildNotePayload(subject, text) {
  const sentences = sampleSentences(text, 9);
  return {
    sections: [
      {
        title: "Core reading",
        bullets: sentences.slice(0, 3).map((sentence) => sentence.slice(0, 220)),
      },
      {
        title: "Exam memory hooks",
        bullets: sentences.slice(3, 6).map((sentence) => sentence.slice(0, 220)),
      },
      {
        title: "Revision prompts",
        bullets: [
          `Explain the governing principle in ${subject} without looking at the material.`,
          `Mark one easy, one medium, and one difficult sub-topic for spaced revision.`,
          `Connect this chapter to a past-paper style case or adjustment.`,
        ],
      },
    ],
  };
}

function buildSummaryPayload(subject, text) {
  const bullets = sampleSentences(text, 5);
  return {
    bullets: bullets.length
      ? bullets.map((sentence) => sentence.slice(0, 220))
      : [
          `${subject} concepts seeded from ICAI CA Final material.`,
          "Use this source to test AI notes, flashcards, and search.",
          "Review logs and focus sessions are distributed across one year.",
        ],
  };
}

function buildCards(material, text, materialIndex) {
  const sentences = sampleSentences(text, 10);
  return Array.from({ length: 12 }, (_, index) => {
    const sentence = sentences[index % Math.max(sentences.length, 1)] || material.preview;
    const rank = ["N", "S", "A", "B", "C"][(index + materialIndex) % 5];
    const daysAgo = (materialIndex * 19 + index * 7) % 360;
    return {
      id: uuid(),
      material_id: material.id,
      topic: `${material.subject} checkpoint ${index + 1}`,
      prompt: `What should you remember from ${material.title} checkpoint ${index + 1}?`,
      answer: sentence.slice(0, 260),
      source_excerpt: sentence.slice(0, 220),
      origin: index % 3 === 0 ? "human" : "ai",
      rank,
      due_at: isoDaysAgo(Math.max(0, daysAgo - 14)),
      interval_days: [0, 1, 3, 7, 14, 30][index % 6],
      ease: 2.05 + (index % 4) * 0.16,
      repetitions: index % 8,
      last_reviewed_at: index % 2 === 0 ? isoDaysAgo(daysAgo) : null,
      created_at: isoDaysAgo(daysAgo + 4),
    };
  });
}

function buildSyntheticContent(subject, chapter) {
  return [
    `${subject} - ${chapter}. This seeded CA Final study item is for analytics testing.`,
    `The topic tests reading coverage, note generation, flashcard generation, course progression, and review load.`,
    `Students should identify the rule, exception, numerical implication, presentation requirement, and exam trigger.`,
    `A medium difficulty question asks for application of ${chapter} to a practical case with supporting reasoning.`,
    `A difficult question combines ${chapter} with another topic and requires structured conclusion writing.`,
    `Revision cue: define the principle, apply it to facts, list common mistakes, and close with a concise answer.`,
  ].join(" ");
}

async function seedUser(user) {
  const pdfTexts = [];
  for (const source of caFinalSources) {
    pdfTexts.push({ source, text: await fetchPdfText(source) });
  }

  const folders = syntheticSubjects.map((subject, index) => ({
    id: uuid(),
    user_id: user.id,
    name: subject,
    description: `CA Final ${subject} seeded test workspace`,
    created_at: isoDaysAgo(365 - index),
  }));
  const folderBySubject = new Map(folders.map((folder) => [folder.name, folder]));

  const materials = [];

  pdfTexts.forEach(({ source, text }, index) => {
    materials.push({
      id: uuid(),
      user_id: user.id,
      title: source.title,
      subject: source.subject,
      category: source.category === "case-study" ? "question-bank" : source.category,
      folder_id: folderBySubject.get(source.subject)?.id ?? null,
      file_name: cleanFileName(source.pdfUrl),
      mime_type: "application/pdf",
      file_path: source.pdfUrl,
      preview: text.slice(0, 220),
      content: [
        `Source: ${source.pdfUrl}`,
        `ICAI page: ${source.sourcePage}`,
        "",
        text,
      ].join("\n"),
      word_count: wordCount(text),
      created_at: isoDaysAgo(360 - index * 14),
    });
  });

  syntheticSubjects.forEach((subject, subjectIndex) => {
    chapterNames[subject].slice(0, 4).forEach((chapter, chapterIndex) => {
      const content = buildSyntheticContent(subject, chapter, subjectIndex * 10 + chapterIndex);
      materials.push({
        id: uuid(),
        user_id: user.id,
        title: `${subject} Practice Pack - ${chapter}`,
        subject,
        category: chapterIndex % 2 === 0 ? "past-paper" : "question-bank",
        folder_id: folderBySubject.get(subject)?.id ?? null,
        file_name: `${subject.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${chapterIndex + 1}.pdf`,
        mime_type: "application/pdf",
        file_path: null,
        preview: content.slice(0, 220),
        content,
        word_count: wordCount(content),
        created_at: isoDaysAgo(330 - subjectIndex * 25 - chapterIndex * 4),
      });
    });
  });

  const analyses = [];
  materials.forEach((material, index) => {
    const summary = buildSummaryPayload(material.subject, material.content);
    const notes = buildNotePayload(material.subject, material.content);
    analyses.push(
      {
        id: uuid(),
        material_id: material.id,
        kind: "summary",
        title: `${material.title} summary`,
        payload: summary,
        created_at: material.created_at,
        updated_at: material.created_at,
      },
      {
        id: uuid(),
        material_id: material.id,
        kind: "notes",
        title: `${material.title} notes`,
        payload: notes,
        created_at: material.created_at,
        updated_at: material.created_at,
      },
      {
        id: uuid(),
        material_id: material.id,
        kind: "notebook-html",
        title: `${material.title} notebook`,
        payload: {
          html: `<h1>${material.title}</h1><h2>Summary</h2><ul>${summary.bullets
            .map((bullet) => `<li>${bullet}</li>`)
            .join("")}</ul><h2>Notes</h2>${notes.sections
            .map((section) => `<h3>${section.title}</h3><ul>${section.bullets.map((bullet) => `<li>${bullet}</li>`).join("")}</ul>`)
            .join("")}`,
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
              frequency: 1 + (index % 6),
              sampleQuestions: [
                `Apply ${material.subject} principles to a CA Final case.`,
                `Identify risks and revision checkpoints in ${material.title}.`,
              ],
              highlights: [],
            },
          ],
        },
        created_at: material.created_at,
        updated_at: material.created_at,
      },
    );
  });

  const cards = materials.flatMap((material, index) => buildCards(material, material.content, index));
  const reviewLogs = [];
  for (let day = 364; day >= 0; day -= 1) {
    const reviewsToday = day % 11 === 0 ? 0 : 1 + (day % 5);
    for (let index = 0; index < reviewsToday; index += 1) {
      const card = cards[(day * 3 + index) % cards.length];
      reviewLogs.push({
        id: uuid(),
        card_id: card.id,
        rating: 2 + ((day + index) % 4),
        due_before: isoDaysAgo(day + 1),
        due_after: isoDaysAgo(Math.max(day - (2 + index), 0)),
        created_at: isoDaysAgo(day, 9 + (index % 8)),
      });
    }
  }

  const subjects = syntheticSubjects.map((subject, index) => ({
    id: uuid(),
    user_id: user.id,
    name: subject,
    created_at: isoDaysAgo(365 - index),
  }));
  const chapters = subjects.flatMap((subject, subjectIndex) =>
    chapterNames[subject.name].map((chapter, chapterIndex) => {
      const progressSeed = (subjectIndex + chapterIndex) % 8;
      return {
        id: uuid(),
        subject_id: subject.id,
        title: chapter,
        difficulty: ["easy", "medium", "difficult"][(subjectIndex + chapterIndex) % 3],
        lecture_done: progressSeed >= 1,
        revision1_done: progressSeed >= 2,
        revision2_done: progressSeed >= 4,
        revision3_done: progressSeed >= 6,
        created_at: isoDaysAgo(340 - subjectIndex * 20 - chapterIndex * 3),
      };
    }),
  );

  const studyDays = Array.from({ length: 365 }, (_, index) => {
    const daysAgo = 364 - index;
    const subject = syntheticSubjects[index % syntheticSubjects.length];
    const chapter = chapterNames[subject][index % chapterNames[subject].length];
    const completed = index % 6 !== 0;
    return {
      user_id: user.id,
      date: dateDaysAgo(daysAgo),
      target: `${subject}: ${chapter}`,
      studied: completed ? `Completed ${chapter} revision and reviewed linked cards.` : "",
      tasks: [
        {
          id: uuid(),
          text: `Read ${chapter}`,
          completed,
          carriedFromDate: null,
          priority: index % 10 === 0 ? "important" : "normal",
        },
        {
          id: uuid(),
          text: `Review ${subject} flashcards`,
          completed: index % 4 !== 0,
          carriedFromDate: null,
          priority: index % 7 === 0 ? "important" : "normal",
        },
      ],
      completed,
      rolled_from_date: null,
      updated_at: isoDaysAgo(daysAgo, 20),
    };
  });

  const pomodoros = [];
  for (let day = 364; day >= 0; day -= 1) {
    const sessionCount = day % 9 === 0 ? 0 : 1 + (day % 4);
    for (let session = 0; session < sessionCount; session += 1) {
      const subject = syntheticSubjects[(day + session) % syntheticSubjects.length];
      pomodoros.push({
        id: uuid(),
        user_id: user.id,
        intention: `${subject} focus block ${session + 1}`,
        focus_minutes: 25 + ((day + session) % 4) * 10,
        break_minutes: session % 2 === 0 ? 5 : 10,
        completed_at: isoDaysAgo(day, 7 + session * 3),
      });
    }
  }

  const lectureNotes = pdfTexts.map(({ source, text }, index) => ({
    id: uuid(),
    user_id: user.id,
    title: `${source.subject} ICAI PDF`,
    folder_id: folderBySubject.get(source.subject)?.id ?? null,
    material_id: materials[index].id,
    drive_url: source.pdfUrl,
    file_name: cleanFileName(source.pdfUrl),
    mime_type: "application/pdf",
    local_path: null,
    preview: text.slice(0, 220),
    created_at: isoDaysAgo(320 - index * 18),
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
  await upsertRows("app_settings", [
    { user_id: user.id, key: "dailyFocusMinutes", value: 150, updated_at: new Date().toISOString() },
    { user_id: user.id, key: "weeklyReviewTarget", value: 80, updated_at: new Date().toISOString() },
    { user_id: user.id, key: "weeklyPomodoroTarget", value: 18, updated_at: new Date().toISOString() },
    { user_id: user.id, key: "storageProvider", value: "local", updated_at: new Date().toISOString() },
  ], "user_id,key");

  return {
    folders: folders.length,
    materials: materials.length,
    pdfMaterials: pdfTexts.length,
    analyses: analyses.length,
    cards: cards.length,
    reviewLogs: reviewLogs.length,
    subjects: subjects.length,
    chapters: chapters.length,
    studyDays: studyDays.length,
    pomodoros: pomodoros.length,
    lectureNotes: lectureNotes.length,
    sourcePages: caFinalSources.map((source) => source.sourcePage),
  };
}

const started = performance.now();
const user = await getOrCreateUser();
const seeded = await seedUser(user);

if (shouldCreateUser) {
  const { error } = await anon.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`seeded account sign-in check failed: ${error.message}`);
  }
  await anon.auth.signOut();
}

console.log(JSON.stringify({
  runId,
  user: {
    id: user.id,
    email,
    password: shouldCreateUser ? password : "(existing user password unchanged)",
    created: user.created,
  },
  seeded,
  elapsedMs: Math.round(performance.now() - started),
}, null, 2));
