#!/usr/bin/env node
// Imports the complete CA Final kit into the live catalog: the published course, its six papers and
// chapters, every flashcard, the ICAI source PDFs (hosted in the app's reader, with each card linked
// to its cited pages) and the past-paper, RTP and MTP questions and MCQs.
//
// Usage:
//   node --env-file=.env.local scripts/import-ca-final.mjs \
//     --data <artifact data dir> --export <ca-final-flashcards-export dir> --owner <admin email> [--dry-run]
//
// Re-running is safe: cards match on card ID, documents on source ID, questions on question ID.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

import { buildDeck, caFinalSubjects, plainText } from "./ca-final-deck.mjs";

const COURSE = { slug: "ca-final", name: "CA Final" };
const LINK_ROLES = new Set(["book_text", "question", "official_suggested_answer", "academic_update", "question_and_answer"]);
const DOC_KINDS = {
  study_material_chapter: "Module",
  study_material_initial_pages: "Module",
  revision_test_paper: "RTP",
  mock_test_paper_questions: "MTP",
  mock_test_paper_answers: "MTP",
  exam_question_paper: "Past paper",
  suggested_answers: "Past paper",
};

/** A stable UUID for a text key, so re-imports reuse the same row. */
export function stableId(key) {
  const h = createHash("sha256").update("study-atlas:" + key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const readLines = (path) => readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const subjectCodeFor = (key) => ({ audit: "AUDIT", fr: "FR", afm: "AFM", dt: "DT", idt: "IDT", ibs: "IBS" })[key];

/** Short reader title, e.g. "AUDIT · Ch 6 Audit Planning" or "AUDIT · RTP Nov 2026". */
export function documentTitle(source, chapterTitles) {
  const code = subjectCodeFor(source.subject) ?? source.subject.toUpperCase();
  if (source.document_type === "study_material_chapter" && source.chapter != null) {
    const unit = source.title.match(/Unit (\d+)/i);
    const title = chapterTitles.get(String(source.chapter));
    return `${code} · Ch ${source.chapter}${unit ? ` Unit ${unit[1]}` : ""}${title ? ` ${title}` : ""}`;
  }
  const kind = {
    study_material_initial_pages: `Module ${source.module ?? ""} contents`,
    revision_test_paper: "RTP",
    mock_test_paper_questions: "MTP questions",
    mock_test_paper_answers: "MTP answers",
    exam_question_paper: "Question paper",
    suggested_answers: "Suggested answers",
  }[source.document_type];
  const when = source.title.match(/(Jan|May|Sep|Nov)[a-z]* \d{4}/)?.[0] ?? source.exam_attempt ?? "";
  return `${code} · ${kind ?? source.document_type} ${when}`.trim();
}

/** Reader question entries for one document: one per cited page, each listing its card IDs. */
export function pageLinks(sourceId, cards, cardIds) {
  const pages = new Map();
  for (const card of cards) {
    for (const cite of card.citations ?? []) {
      if (cite.source_id !== sourceId || !LINK_ROLES.has(cite.role) || !cardIds.has(card.card_id)) continue;
      const entry = pages.get(cite.pdf_page) ?? { label: cite.printed_page_label ?? `PDF page ${cite.pdf_page}`, page: cite.pdf_page, cards: new Set() };
      entry.cards.add(cardIds.get(card.card_id));
      pages.set(cite.pdf_page, entry);
    }
  }
  const seen = new Set();
  return [...pages.values()]
    .sort((a, b) => a.page - b.page)
    .map((entry) => {
      let label = entry.label;
      if (seen.has(label)) label = `${label} (PDF page ${entry.page})`;
      seen.add(label);
      return { label, page: entry.page, top: 0, cards: [...entry.cards] };
    });
}

export function questionRows(subjectId, chapterIds, data) {
  const list = Array.isArray(data) ? data : data.items ?? [];
  return list.map((q, index) => ({
    external_key: q.id,
    subject_id: subjectId,
    chapter_id: chapterIds.get(String(q.ch)) ?? null,
    kind: "descriptive",
    source_label: q.src ?? "",
    number: String(q.n ?? ""),
    topic: q.topic ?? "",
    body: plainText(Array.isArray(q.text) ? q.text.join("\n") : q.text) || "(question text unavailable)",
    answer: plainText(Array.isArray(q.ans) ? q.ans.join("\n") : q.ans ?? ""),
    // Mixed batches send every column, so descriptive rows spell out the MCQ fields.
    case_id: null,
    options: [],
    correct_option: null,
    source_url: q.url ?? null,
    sort_order: index,
  }));
}

export function mcqRows(subjectId, chapterIds, caseIds, data) {
  return (data.items ?? []).map((q, index) => ({
    external_key: "mcq:" + q.id, // MCQ IDs can repeat descriptive question IDs from the same paper
    subject_id: subjectId,
    chapter_id: chapterIds.get(String(q.ch)) ?? null,
    case_id: q.case ? caseIds.get(q.case) ?? null : null,
    kind: "mcq",
    source_label: q.src ?? "",
    number: String(q.n ?? ""),
    topic: q.topic ?? "",
    body: plainText((q.stem ?? []).join("\n")) || "(question text unavailable)",
    options: (q.opts ?? []).map((o) => plainText(o)),
    correct_option: q.ans ?? null,
    answer: "",
    source_url: q.url ?? null,
    sort_order: index,
  }));
}

function chunk(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function must(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return data;
}

async function main() {
  const { values } = parseArgs({
    options: { data: { type: "string" }, export: { type: "string" }, owner: { type: "string" }, "dry-run": { type: "boolean" } },
  });
  if (!values.data || !values.export || !values.owner) {
    console.error("Usage: node --env-file=.env.local scripts/import-ca-final.mjs --data <dir> --export <dir> --owner <email> [--dry-run]");
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  const db = createClient(url, key, { auth: { persistSession: false } });
  const dry = Boolean(values["dry-run"]);

  const deck = buildDeck(values.data);
  const exportCards = readLines(join(values.export, "flashcards.jsonl"));
  const sources = readLines(join(values.export, "source_index.jsonl"));
  const deckKeys = new Set(deck.map((row) => row.cardKey));
  const missing = exportCards.filter((card) => !deckKeys.has(card.card_id));
  if (missing.length) throw new Error(`Export cards missing from the deck: ${missing.slice(0, 5).map((c) => c.card_id).join(", ")}`);

  // Owner of the hosted PDFs.
  let owner = null;
  for (let page = 1; !owner; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    owner = data.users.find((u) => u.email?.toLowerCase() === values.owner.toLowerCase());
    if (data.users.length < 200) break;
  }
  if (!owner) throw new Error(`No account for ${values.owner}.`);

  console.log(`${deck.length} cards, ${sources.length} sources, owner found.${dry ? " Dry run: nothing written." : ""}`);
  if (dry) return;

  // Course, subjects, chapters.
  const course = (await must(db.from("courses").upsert({ slug: COURSE.slug, name: COURSE.name, is_published: true, sort_order: 0 }, { onConflict: "slug" }).select("id").single())).id;
  const subjectIds = new Map();
  for (const [index, subject] of caFinalSubjects.entries()) {
    const row = await must(
      db.from("catalog_subjects").upsert({ course_id: course, code: subject.code, name: subject.name, sort_order: index + 1 }, { onConflict: "course_id,code" }).select("id").single(),
    );
    subjectIds.set(subject.code, row.id);
  }
  const chapterIds = new Map(); // `${code}|${number}` -> id
  const chapterTitles = new Map(); // code -> Map(number -> title)
  for (const subject of caFinalSubjects) {
    const subjectId = subjectIds.get(subject.code);
    const existing = await must(db.from("catalog_chapters").select("id,number").eq("subject_id", subjectId));
    const byNumber = new Map(existing.map((c) => [c.number, c.id]));
    const chapters = readJson(join(values.data, subject.dir, "cards.json")).chapters ?? [];
    chapterTitles.set(subject.code, new Map(chapters.map((c) => [String(c.n), c.title])));
    for (const chapter of chapters) {
      const number = String(chapter.n);
      const values_ = { subject_id: subjectId, number, title: chapter.title, sort_order: Number(chapter.n) * 100 || 0 };
      if (byNumber.has(number)) {
        await must(db.from("catalog_chapters").update(values_).eq("id", byNumber.get(number)));
      } else {
        byNumber.set(number, (await must(db.from("catalog_chapters").insert(values_).select("id").single())).id);
      }
      chapterIds.set(`${subject.code}|${number}`, byNumber.get(number));
    }
  }

  // Cards.
  const cardIds = new Map();
  for (const keys of chunk(deck.map((r) => r.cardKey), 200)) {
    for (const row of await must(db.from("study_cards").select("id,external_key").is("owner_id", null).in("external_key", keys))) {
      cardIds.set(row.external_key, row.id);
    }
  }
  const inserts = [];
  let updated = 0;
  for (const [index, row] of deck.entries()) {
    const values_ = {
      chapter_id: chapterIds.get(`${row.subjectCode}|${row.chapterNumber}`),
      topic: row.topic,
      prompt: row.prompt,
      answer: row.answer,
      explanation: row.explanation || null,
      source_page: row.sourcePage,
      source_kind: row.sourceKind,
      sort_order: index,
    };
    if (cardIds.has(row.cardKey)) {
      await must(db.from("study_cards").update(values_).eq("id", cardIds.get(row.cardKey)).is("owner_id", null));
      updated += 1;
    } else {
      inserts.push({ ...values_, external_key: row.cardKey, owner_id: null, origin: "official", status: "active" });
    }
  }
  for (const batch of chunk(inserts, 300)) {
    for (const row of await must(db.from("study_cards").insert(batch).select("id,external_key"))) cardIds.set(row.external_key, row.id);
  }
  console.log(`Cards: ${inserts.length} added, ${updated} updated.`);

  // Source PDFs in the reader, linked to cards by cited page.
  const { PDFParse } = await import("pdf-parse");
  const cited = new Set(exportCards.flatMap((c) => (c.citations ?? []).map((x) => x.source_id)));
  let hosted = 0;
  for (const source of sources) {
    if (!cited.has(source.source_id)) continue;
    const file = join(values.export, source.file_path);
    if (!existsSync(file)) throw new Error(`Missing ${file}`);
    const bytes = readFileSync(file);
    const id = stableId("source:" + source.source_id);
    const path = `${owner.id}/${id}.pdf`;
    const { error: uploadError } = await db.storage.from("atlas-reader").upload(path, bytes, { contentType: "application/pdf", upsert: true });
    if (uploadError) throw new Error(`${source.source_id}: ${uploadError.message}`);
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    let texts;
    try {
      texts = (await parser.getText()).pages.map((p) => p.text.replaceAll("\0", ""));
    } finally {
      await parser.destroy();
    }
    const code = subjectCodeFor(source.subject);
    await must(
      db.from("reader_documents").upsert({
        id,
        owner_id: owner.id,
        title: documentTitle(source, chapterTitles.get(code) ?? new Map()),
        kind: DOC_KINDS[source.document_type] ?? "Module",
        published: true,
        pages: texts.length,
        page_text: texts,
        questions: pageLinks(source.source_id, exportCards, cardIds),
      }),
    );
    hosted += 1;
  }
  console.log(`Reader documents: ${hosted} hosted and linked.`);

  // Questions and MCQs.
  let questionCount = 0;
  for (const subject of caFinalSubjects) {
    const subjectId = subjectIds.get(subject.code);
    const chapters = new Map(
      [...chapterIds].filter(([k]) => k.startsWith(subject.code + "|")).map(([k, v]) => [k.split("|")[1], v]),
    );
    const folder = join(values.data, subject.dir);
    const mcqs = existsSync(join(folder, "mcqs.json")) ? readJson(join(folder, "mcqs.json")) : { cases: {}, items: [] };
    const caseIds = new Map();
    const cases = Object.entries(mcqs.cases ?? {}).map(([key, lines]) => ({
      external_key: key,
      subject_id: subjectId,
      title: plainText(lines[0] ?? ""),
      body: plainText(lines.slice(1).join("\n")),
    }));
    for (const batch of chunk(cases, 200)) {
      for (const row of await must(db.from("exam_cases").upsert(batch, { onConflict: "external_key" }).select("id,external_key"))) caseIds.set(row.external_key, row.id);
    }
    const rows = [
      ...(existsSync(join(folder, "questions.json")) ? questionRows(subjectId, chapters, readJson(join(folder, "questions.json"))) : []),
      ...mcqRows(subjectId, chapters, caseIds, mcqs),
    ];
    for (const batch of chunk(rows, 200)) await must(db.from("exam_questions").upsert(batch, { onConflict: "external_key" }));
    questionCount += rows.length;
    console.log(`${subject.code}: ${rows.length} questions and MCQs, ${cases.length} cases.`);
  }
  console.log(`Done: ${deck.length} cards, ${hosted} documents, ${questionCount} questions.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
