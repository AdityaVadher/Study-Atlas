import type { SupabaseClient } from "@supabase/supabase-js";

import { studySubjectKey, studySubjectOptions } from "./study-subjects.ts";

/**
 * Seeds a student's Course Track (course_subjects / course_chapters) from the published
 * catalog. No server-only imports so tests and scripts can pass their own client.
 * Pure helpers first, then the idempotent writer.
 */

export type CatalogSubjectRow = { id: string; code: string; name: string; sort_order: number };
export type CatalogChapterRow = { subject_id: string; number: string; title: string; sort_order: number };
export type SeedSubject = { name: string; chapters: string[] };

/** The six papers in study order: AFM, FR, Audit, DT, IDT, IBS. */
const paperOrder = studySubjectOptions(["AFM", "FR", "Audit", "DT", "IDT", "IBS"]).map((paper) => paper.key);

/** Rank of a subject name among the six papers; anything else follows them. */
export function paperRank(name: string) {
  const index = paperOrder.indexOf(studySubjectKey(name));
  return index === -1 ? paperOrder.length : index;
}

/** Order Course Track subjects: the six papers first in study order, then the rest by name. */
export function sortTrackSubjects<T extends { name: string }>(subjects: T[]): T[] {
  return [...subjects].sort(
    (a, b) => paperRank(a.name) - paperRank(b.name) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
  );
}

function numberValue(number: string) {
  const match = number.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
}

/** Chapters in numeric order ("2" before "10", "3A" after "3"), then catalog order. */
export function sortCatalogChapters<T extends { number: string; sort_order: number }>(chapters: T[]): T[] {
  return [...chapters].sort(
    (a, b) =>
      numberValue(a.number) - numberValue(b.number) ||
      a.sort_order - b.sort_order ||
      a.number.localeCompare(b.number, undefined, { numeric: true, sensitivity: "base" }),
  );
}

/** "Ch 3 · Presentation of items ..." — the number stays visible in a flat list. */
export function seedChapterTitle(number: string, title: string) {
  const text = title.trim();
  if (/^ch(apter)?\.?\s*\d/i.test(text)) return text;
  return `Ch ${number.trim()} · ${text}`;
}

/** Catalog subjects and chapters → what to write, in paper order with chapters in order. */
export function buildCatalogSeed(subjects: CatalogSubjectRow[], chapters: CatalogChapterRow[]): SeedSubject[] {
  const seeded = subjects
    .map((subject) => {
      const known = studySubjectOptions([subject.code])[0];
      const name = known && !known.key.startsWith("custom:") ? known.name : subject.name.trim();
      return {
        sortOrder: subject.sort_order,
        subject: {
          name,
          chapters: sortCatalogChapters(chapters.filter((chapter) => chapter.subject_id === subject.id)).map((chapter) =>
            seedChapterTitle(chapter.number, chapter.title),
          ),
        },
      };
    })
    .filter(({ subject }) => subject.name);
  return seeded
    .sort((a, b) => paperRank(a.subject.name) - paperRank(b.subject.name) || a.sortOrder - b.sortOrder)
    .map(({ subject }) => subject);
}

/** One row per subject. created_at is spaced so the stored order survives sorting by it. */
export function seedSubjectRows(userId: string, seed: SeedSubject[], startMs: number) {
  return seed.map((subject, index) => ({
    user_id: userId,
    name: subject.name,
    created_at: new Date(startMs + index).toISOString(),
  }));
}

/** Chapter rows for the subjects that were actually inserted. created_at keeps catalog order. */
export function seedChapterRows(subjectIdByName: Map<string, string>, seed: SeedSubject[], startMs: number) {
  let tick = 0;
  return seed.flatMap((subject) => {
    const subjectId = subjectIdByName.get(subject.name);
    if (!subjectId) return [];
    return subject.chapters.map((title) => ({
      subject_id: subjectId,
      title,
      difficulty: "medium",
      lecture_done: false,
      revision1_done: false,
      revision2_done: false,
      revision3_done: false,
      created_at: new Date(startMs + tick++).toISOString(),
    }));
  });
}

export const courseTrackSeededKey = "courseTrackSeeded";

export type SeedResult = { catalogAvailable: boolean; subjectsCreated: number; chaptersCreated: number };

/** Read the published catalog. Returns [] when no published course or no subjects exist. */
export async function loadCatalogSeed(supabase: SupabaseClient, courseSlug = "ca-final"): Promise<SeedSubject[]> {
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id")
    .eq("slug", courseSlug)
    .eq("is_published", true)
    .maybeSingle();
  if (courseError) throw new Error(courseError.message);
  if (!course) return [];

  const { data: subjects, error: subjectError } = await supabase
    .from("catalog_subjects")
    .select("id,code,name,sort_order")
    .eq("course_id", course.id)
    .order("sort_order");
  if (subjectError) throw new Error(subjectError.message);
  if (!subjects?.length) return [];

  const { data: chapters, error: chapterError } = await supabase
    .from("catalog_chapters")
    .select("subject_id,number,title,sort_order")
    .in(
      "subject_id",
      subjects.map((row) => row.id as string),
    );
  if (chapterError) throw new Error(chapterError.message);

  return buildCatalogSeed(subjects as CatalogSubjectRow[], (chapters ?? []) as CatalogChapterRow[]);
}

/**
 * Insert the catalog papers and chapters for a user. Idempotent: subjects use ON CONFLICT
 * (user_id, name) DO NOTHING and chapters are written only for subjects this call inserted,
 * so a concurrent or repeated call adds nothing. Existing subjects are never touched.
 */
export async function seedCourseTrackFromCatalog(supabase: SupabaseClient, userId: string, courseSlug = "ca-final"): Promise<SeedResult> {
  const seed = await loadCatalogSeed(supabase, courseSlug);
  if (seed.length === 0) return { catalogAvailable: false, subjectsCreated: 0, chaptersCreated: 0 };

  const startMs = Date.now();
  const { data: inserted, error: subjectError } = await supabase
    .from("course_subjects")
    .upsert(seedSubjectRows(userId, seed, startMs), { onConflict: "user_id,name", ignoreDuplicates: true })
    .select("id,name");
  if (subjectError) throw new Error(subjectError.message);

  const subjectIdByName = new Map((inserted ?? []).map((row) => [row.name as string, row.id as string]));
  const chapterRows = seedChapterRows(subjectIdByName, seed, startMs);
  if (chapterRows.length > 0) {
    const { error: chapterError } = await supabase.from("course_chapters").insert(chapterRows);
    if (chapterError) throw new Error(chapterError.message);
  }

  return { catalogAvailable: true, subjectsCreated: subjectIdByName.size, chaptersCreated: chapterRows.length };
}

async function markSeeded(supabase: SupabaseClient, userId: string) {
  const { error } = await supabase
    .from("app_settings")
    .upsert({ user_id: userId, key: courseTrackSeededKey, value: true, updated_at: new Date().toISOString() }, { onConflict: "user_id,key" });
  if (error) throw new Error(error.message);
}

/**
 * First visit only: if the account has never been seeded and has no subjects, seed from the
 * catalog. The flag is recorded either way once the catalog was available, so a student who
 * later deletes every subject is not re-seeded. Returns true only when rows were created.
 */
export async function ensureCourseTrackSeeded(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data: flag, error: flagError } = await supabase
    .from("app_settings")
    .select("value")
    .eq("user_id", userId)
    .eq("key", courseTrackSeededKey)
    .maybeSingle();
  if (flagError) throw new Error(flagError.message);
  if (flag) return false;

  const { count, error: countError } = await supabase
    .from("course_subjects")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (countError) throw new Error(countError.message);

  if ((count ?? 0) > 0) {
    await markSeeded(supabase, userId);
    return false;
  }

  const result = await seedCourseTrackFromCatalog(supabase, userId);
  if (result.catalogAvailable) await markSeeded(supabase, userId);
  return result.subjectsCreated > 0;
}
