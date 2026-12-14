import "server-only";

import { createHash } from "node:crypto";

import * as XLSX from "xlsx";

import { createSupabaseAdminClient } from "@/lib/supabase";
import type { CourseSummary, OfficialDeckImportResult, OfficialDeckRow } from "@/lib/types";

const MAX_ROWS = 20_000;
const BATCH = 500;

/** Header names accepted for each field (case- and spacing-insensitive). */
const columnAliases: Record<keyof OfficialDeckRow, string[]> = {
  subjectCode: ["subject_code", "subject code", "subjectcode", "paper_code", "paper code"],
  subjectName: ["subject_name", "subject name", "subject", "paper"],
  chapterNumber: ["chapter_number", "chapter number", "chapter_no", "chapter no", "chapter"],
  chapterTitle: ["chapter_title", "chapter title", "chapter name"],
  cardKey: ["card_key", "card key", "card_id", "card id", "key", "id"],
  topic: ["topic"],
  prompt: ["question", "prompt", "front"],
  answer: ["answer", "back"],
  explanation: ["explanation", "detail", "notes"],
  sourcePage: ["source_page", "source page", "page", "module page"],
};

export const deckTemplateCsv = [
  "subject_code,subject_name,chapter_number,chapter_title,card_key,topic,question,answer,explanation,source_page",
  "FR,Financial Reporting,1,Chapter title here,FR-01-001,Short topic,Exam-style question here?,Answer students should recall.,Optional longer explanation shown after the answer.,12",
].join("\n");

function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/\s+/g, " ");
}

function cell(row: Record<string, unknown>, field: keyof OfficialDeckRow) {
  const aliases = columnAliases[field];
  const key = Object.keys(row).find((candidate) => aliases.includes(normalizeHeader(candidate)));
  return key ? String(row[key] ?? "").trim() : "";
}

function derivedKey(row: Pick<OfficialDeckRow, "subjectCode" | "chapterNumber" | "prompt">) {
  const text = `${row.subjectCode}|${row.chapterNumber}|${row.prompt.toLowerCase().replace(/\s+/g, " ").trim()}`;
  return `auto:${createHash("sha256").update(text).digest("hex").slice(0, 24)}`;
}

/** Numeric part of a chapter number for ordering ("3A" -> 3, "Unit 12" -> 12). */
function chapterSortValue(number: string) {
  const match = number.match(/\d+(\.\d+)?/);
  return match ? Math.round(Number(match[0]) * 100) : 0;
}

export type ParsedDeck = {
  rows: OfficialDeckRow[];
  errors: string[];
  derivedKeys: number;
};

export function parseDeckFile(buffer: Buffer): ParsedDeck {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  if (!sheet) {
    return { rows: [], errors: ["The file has no sheets."], derivedKeys: 0 };
  }

  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  const errors: string[] = [];
  const rows: OfficialDeckRow[] = [];
  const seenKeys = new Map<string, number>();
  let derivedKeys = 0;

  if (raw.length > MAX_ROWS) {
    return { rows: [], errors: [`The file has ${raw.length} rows; upload at most ${MAX_ROWS} at a time.`], derivedKeys: 0 };
  }

  raw.forEach((entry, index) => {
    const line = index + 2; // header is line 1
    const pageText = cell(entry, "sourcePage");
    const sourcePage = pageText ? Number.parseInt(pageText, 10) : null;
    const row: OfficialDeckRow = {
      subjectCode: cell(entry, "subjectCode").toUpperCase(),
      subjectName: cell(entry, "subjectName"),
      chapterNumber: cell(entry, "chapterNumber"),
      chapterTitle: cell(entry, "chapterTitle"),
      cardKey: cell(entry, "cardKey"),
      topic: cell(entry, "topic"),
      prompt: cell(entry, "prompt"),
      answer: cell(entry, "answer"),
      explanation: cell(entry, "explanation"),
      sourcePage: sourcePage !== null && Number.isFinite(sourcePage) ? sourcePage : null,
    };

    if (!row.prompt && !row.answer && !row.subjectCode) {
      return; // blank line
    }

    const missing = (["subjectCode", "subjectName", "chapterNumber", "chapterTitle", "prompt", "answer"] as const).filter(
      (field) => !row[field],
    );

    if (missing.length > 0) {
      errors.push(`Row ${line}: missing ${missing.map((field) => columnAliases[field][0]).join(", ")}.`);
      return;
    }

    if (pageText && row.sourcePage === null) {
      errors.push(`Row ${line}: source_page "${pageText}" is not a number.`);
      return;
    }

    if (!row.cardKey) {
      row.cardKey = derivedKey(row);
      derivedKeys += 1;
    }

    const firstLine = seenKeys.get(row.cardKey);
    if (firstLine) {
      errors.push(`Row ${line}: card_key "${row.cardKey}" repeats row ${firstLine}.`);
      return;
    }

    seenKeys.set(row.cardKey, line);
    rows.push(row);
  });

  if (rows.length === 0 && errors.length === 0) {
    errors.push(
      "No cards found. Use the template columns: subject_code, subject_name, chapter_number, chapter_title, card_key, question, answer.",
    );
  }

  return { rows, errors, derivedKeys };
}

function client() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

function chunk<T>(items: T[], size = BATCH) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * Adds or updates official cards for one course. Cards are matched on card_key, so re-uploading an
 * edited sheet updates cards in place and keeps every student's progress. Nothing is deleted: cards
 * missing from the file stay as they are.
 */
export async function importOfficialDeck(courseId: string, rows: OfficialDeckRow[]): Promise<OfficialDeckImportResult> {
  const supabase = client();
  const result: OfficialDeckImportResult = {
    subjectsCreated: 0,
    chaptersCreated: 0,
    cardsCreated: 0,
    cardsUpdated: 0,
    cardsUnchanged: 0,
  };

  const { data: course, error: courseError } = await supabase.from("courses").select("id").eq("id", courseId).maybeSingle();
  if (courseError) throw new Error(courseError.message);
  if (!course) throw new Error("That course doesn't exist.");

  // Look up the course subjects without changing the catalog.
  const { data: subjectRows, error: subjectError } = await supabase
    .from("catalog_subjects")
    .select("id,code,name,sort_order")
    .eq("course_id", courseId);
  if (subjectError) throw new Error(subjectError.message);

  // Check card keys before making any catalog changes.
  type ExistingCard = {
    id: string;
    external_key: string;
    chapter_id: string;
    topic: string;
    prompt: string;
    answer: string;
    explanation: string | null;
    source_page: number | null;
    sort_order: number;
    status: string;
    content_version: number;
  };
  const existingCards = new Map<string, ExistingCard>();

  for (const keys of chunk(rows.map((row) => row.cardKey), 200)) {
    const { data, error } = await supabase
      .from("study_cards")
      .select("id,external_key,chapter_id,topic,prompt,answer,explanation,source_page,sort_order,status,content_version")
      .is("owner_id", null)
      .in("external_key", keys);
    if (error) throw new Error(error.message);
    for (const card of (data ?? []) as ExistingCard[]) {
      existingCards.set(card.external_key, card);
    }
  }

  const existingChapterIds = [...new Set([...existingCards.values()].map((card) => card.chapter_id))];
  const courseSubjectIds = new Set((subjectRows ?? []).map((subject) => subject.id));
  const courseChapterIds = new Set<string>();

  for (const ids of chunk(existingChapterIds, 200)) {
    const { data, error } = await supabase.from("catalog_chapters").select("id,subject_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const chapter of data ?? []) {
      if (courseSubjectIds.has(chapter.subject_id)) courseChapterIds.add(chapter.id);
    }
  }

  for (const card of existingCards.values()) {
    if (!courseChapterIds.has(card.chapter_id)) {
      throw new Error(`Card key "${card.external_key}" already belongs to another course. Use a distinct card key.`);
    }
  }

  const subjects = new Map((subjectRows ?? []).map((row) => [String(row.code), row as { id: string; code: string; name: string; sort_order: number }]));
  let nextSubjectSort = Math.max(0, ...Array.from(subjects.values()).map((row) => row.sort_order)) + 1;

  for (const row of rows) {
    const existing = subjects.get(row.subjectCode);

    if (!existing) {
      const { data, error } = await supabase
        .from("catalog_subjects")
        .insert({ course_id: courseId, code: row.subjectCode, name: row.subjectName, sort_order: nextSubjectSort++ })
        .select("id,code,name,sort_order")
        .single();
      if (error) throw new Error(error.message);
      subjects.set(row.subjectCode, data as { id: string; code: string; name: string; sort_order: number });
      result.subjectsCreated += 1;
    } else if (existing.name !== row.subjectName) {
      const { error } = await supabase.from("catalog_subjects").update({ name: row.subjectName }).eq("id", existing.id);
      if (error) throw new Error(error.message);
      existing.name = row.subjectName;
    }
  }

  // Chapters
  const subjectIds = Array.from(new Set(rows.map((row) => subjects.get(row.subjectCode)!.id)));
  const { data: chapterRows, error: chapterError } = await supabase
    .from("catalog_chapters")
    .select("id,subject_id,number,title")
    .in("subject_id", subjectIds);
  if (chapterError) throw new Error(chapterError.message);

  const chapterKey = (subjectId: string, number: string) => `${subjectId}|${number}`;
  const chapters = new Map(
    (chapterRows ?? []).map((row) => [chapterKey(String(row.subject_id), String(row.number)), row as { id: string; title: string }]),
  );

  for (const row of rows) {
    const subjectId = subjects.get(row.subjectCode)!.id;
    const key = chapterKey(subjectId, row.chapterNumber);
    const existing = chapters.get(key);

    if (!existing) {
      const { data, error } = await supabase
        .from("catalog_chapters")
        .insert({
          subject_id: subjectId,
          number: row.chapterNumber,
          title: row.chapterTitle,
          sort_order: chapterSortValue(row.chapterNumber),
        })
        .select("id,title")
        .single();
      if (error) throw new Error(error.message);
      chapters.set(key, data as { id: string; title: string });
      result.chaptersCreated += 1;
    } else if (existing.title !== row.chapterTitle) {
      const { error } = await supabase.from("catalog_chapters").update({ title: row.chapterTitle }).eq("id", existing.id);
      if (error) throw new Error(error.message);
      existing.title = row.chapterTitle;
    }
  }

  const positionInChapter = new Map<string, number>();
  const inserts: Record<string, unknown>[] = [];
  const updates: Array<{ id: string; values: Record<string, unknown> }> = [];
  const now = new Date().toISOString();

  for (const row of rows) {
    const chapterId = chapters.get(chapterKey(subjects.get(row.subjectCode)!.id, row.chapterNumber))!.id;
    const sortOrder = (positionInChapter.get(chapterId) ?? 0) + 1;
    positionInChapter.set(chapterId, sortOrder);

    const values = {
      chapter_id: chapterId,
      topic: row.topic,
      prompt: row.prompt,
      answer: row.answer,
      explanation: row.explanation || null,
      source_page: row.sourcePage,
      sort_order: sortOrder,
    };
    const existing = existingCards.get(row.cardKey);

    if (!existing) {
      inserts.push({ ...values, external_key: row.cardKey, owner_id: null, origin: "official", status: "active" });
      continue;
    }

    const contentChanged =
      existing.prompt !== values.prompt || existing.answer !== values.answer || (existing.explanation ?? null) !== values.explanation;
    const anyChanged =
      contentChanged ||
      existing.chapter_id !== values.chapter_id ||
      existing.topic !== values.topic ||
      existing.source_page !== values.source_page ||
      existing.sort_order !== values.sort_order ||
      existing.status !== "active";

    if (!anyChanged) {
      result.cardsUnchanged += 1;
      continue;
    }

    updates.push({
      id: existing.id,
      values: {
        ...values,
        status: "active",
        updated_at: now,
        content_version: contentChanged ? existing.content_version + 1 : existing.content_version,
      },
    });
  }

  for (const batch of chunk(inserts)) {
    const { error } = await supabase.from("study_cards").insert(batch);
    if (error) throw new Error(error.message);
    result.cardsCreated += batch.length;
  }

  for (const update of updates) {
    const { error } = await supabase.from("study_cards").update(update.values).eq("id", update.id).is("owner_id", null);
    if (error) throw new Error(error.message);
    result.cardsUpdated += 1;
  }

  return result;
}

export async function listCourseSummaries(): Promise<CourseSummary[]> {
  const supabase = client();
  const [{ data: courses, error: courseError }, { data: subjects, error: subjectError }, { data: chapters, error: chapterError }] =
    await Promise.all([
      supabase.from("courses").select("id,slug,name,is_published,sort_order").order("sort_order").order("name"),
      supabase.from("catalog_subjects").select("id,course_id,code,name,sort_order").order("sort_order"),
      supabase.from("catalog_chapters").select("id,subject_id,number,title,sort_order").order("sort_order").order("number"),
    ]);

  if (courseError) throw new Error(courseError.message);
  if (subjectError) throw new Error(subjectError.message);
  if (chapterError) throw new Error(chapterError.message);

  const cardCounts = new Map<string, number>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("study_cards")
      .select("chapter_id")
      .is("owner_id", null)
      .eq("status", "active")
      .order("id")
      .range(offset, offset + 999);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const id = String(row.chapter_id);
      cardCounts.set(id, (cardCounts.get(id) ?? 0) + 1);
    }
    if (!data || data.length < 1000) break;
  }

  return (courses ?? []).map((course) => ({
    id: String(course.id),
    slug: String(course.slug),
    name: String(course.name),
    isPublished: Boolean(course.is_published),
    subjects: (subjects ?? [])
      .filter((subject) => subject.course_id === course.id)
      .map((subject) => ({
        id: String(subject.id),
        code: String(subject.code),
        name: String(subject.name),
        chapters: (chapters ?? [])
          .filter((chapter) => chapter.subject_id === subject.id)
          .map((chapter) => ({
            id: String(chapter.id),
            number: String(chapter.number),
            title: String(chapter.title),
            cardCount: cardCounts.get(String(chapter.id)) ?? 0,
          })),
      })),
  }));
}

export async function createCourse(input: { slug: string; name: string }) {
  const slug = input.slug.trim().toLowerCase();
  const name = input.name.trim();

  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) {
    throw new Error("Use a short slug of lowercase letters, numbers and dashes, like ca-final.");
  }

  if (name.length < 2) {
    throw new Error("Give the course a name.");
  }

  const { error } = await client().from("courses").insert({ slug, name, is_published: false });
  if (error) {
    throw new Error(error.code === "23505" ? "A course with that slug already exists." : error.message);
  }
}

export async function setCoursePublished(courseId: string, isPublished: boolean) {
  const { error } = await client().from("courses").update({ is_published: isPublished }).eq("id", courseId);
  if (error) throw new Error(error.message);
}
