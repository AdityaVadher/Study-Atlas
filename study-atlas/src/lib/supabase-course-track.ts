import "server-only";

import { ensureCourseTrackSeeded, seedCourseTrackFromCatalog, sortTrackSubjects } from "@/lib/course-track-seed";
import { createSupabaseAdminClient } from "@/lib/supabase";
import type { ChapterDifficulty, CourseChapterRecord, CourseSubjectRecord } from "@/lib/types";

type SupabaseCourseSubjectRow = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
};

type SupabaseCourseChapterRow = {
  id: string;
  subject_id: string;
  title: string;
  difficulty: ChapterDifficulty;
  lecture_done: boolean;
  revision1_done: boolean;
  revision2_done: boolean;
  revision3_done: boolean;
  created_at: string;
};

function getCourseTrackClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

function toChapterRecord(row: SupabaseCourseChapterRow): CourseChapterRecord {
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

export async function listSupabaseCourseSubjects(userId: string): Promise<CourseSubjectRecord[]> {
  const supabase = getCourseTrackClient();
  const { data: subjects, error: subjectsError } = await supabase
    .from("course_subjects")
    .select("id,user_id,name,created_at")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (subjectsError) {
    throw new Error(subjectsError.message);
  }

  const subjectRows = (subjects ?? []) as SupabaseCourseSubjectRow[];
  const subjectIds = subjectRows.map((subject) => subject.id);
  let chapterRows: SupabaseCourseChapterRow[] = [];

  if (subjectIds.length > 0) {
    const { data: chapters, error: chaptersError } = await supabase
      .from("course_chapters")
      .select("id,subject_id,title,difficulty,lecture_done,revision1_done,revision2_done,revision3_done,created_at")
      .in("subject_id", subjectIds)
      .order("created_at", { ascending: true });

    if (chaptersError) {
      throw new Error(chaptersError.message);
    }

    chapterRows = (chapters ?? []) as SupabaseCourseChapterRow[];
  }

  const chapters = chapterRows.map(toChapterRecord);

  return sortTrackSubjects(subjectRows).map((subject) => ({
    id: subject.id,
    name: subject.name,
    createdAt: subject.created_at,
    chapters: chapters.filter((chapter) => chapter.subjectId === subject.id),
  }));
}

/** First visit: create the CA Final papers and chapters once. True when rows were created. */
export function ensureSupabaseCourseTrackSeeded(userId: string) {
  return ensureCourseTrackSeeded(getCourseTrackClient(), userId);
}

/** The "Add the CA Final syllabus" button: adds any missing papers, never touches existing ones. */
export function seedSupabaseCourseTrack(userId: string) {
  return seedCourseTrackFromCatalog(getCourseTrackClient(), userId);
}

export async function insertSupabaseCourseSubject(userId: string, name: string): Promise<CourseSubjectRecord> {
  const trimmed = name.trim();

  if (!trimmed) {
    throw new Error("Subject name is required.");
  }

  const supabase = getCourseTrackClient();
  const { data: existing, error: existingError } = await supabase
    .from("course_subjects")
    .select("id,user_id,name,created_at")
    .eq("user_id", userId)
    .ilike("name", trimmed)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    const row = existing as SupabaseCourseSubjectRow;
    return { id: row.id, name: row.name, createdAt: row.created_at, chapters: [] };
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("course_subjects")
    .insert({ id, user_id: userId, name: trimmed, created_at: createdAt })
    .select("id,user_id,name,created_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const row = data as SupabaseCourseSubjectRow;
  return { id: row.id, name: row.name, createdAt: row.created_at, chapters: [] };
}

export async function insertSupabaseCourseChapter(
  userId: string,
  input: { subjectId: string; title: string },
): Promise<CourseChapterRecord> {
  const title = input.title.trim();

  if (!title) {
    throw new Error("Chapter name is required.");
  }

  const supabase = getCourseTrackClient();
  const { data: subject, error: subjectError } = await supabase
    .from("course_subjects")
    .select("id")
    .eq("id", input.subjectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (subjectError) {
    throw new Error(subjectError.message);
  }

  if (!subject) {
    throw new Error("Choose a valid subject before adding a chapter.");
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("course_chapters")
    .insert({
      id,
      subject_id: input.subjectId,
      title,
      difficulty: "medium",
      lecture_done: false,
      revision1_done: false,
      revision2_done: false,
      revision3_done: false,
      created_at: createdAt,
    })
    .select("id,subject_id,title,difficulty,lecture_done,revision1_done,revision2_done,revision3_done,created_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return {
    ...toChapterRecord(data as SupabaseCourseChapterRow),
    priorityReason: "New chapter added.",
  };
}

export async function updateSupabaseCourseChapterProgress(userId: string, input: {
  id: string;
  difficulty?: ChapterDifficulty;
  lectureDone?: boolean;
  revision1Done?: boolean;
  revision2Done?: boolean;
  revision3Done?: boolean;
}) {
  const supabase = getCourseTrackClient();
  const { data: chapter, error: chapterError } = await supabase
    .from("course_chapters")
    .select("id,course_subjects!inner(user_id)")
    .eq("id", input.id)
    .eq("course_subjects.user_id", userId)
    .maybeSingle();

  if (chapterError) {
    throw new Error(chapterError.message);
  }

  if (!chapter) {
    throw new Error("Choose a valid chapter to update.");
  }

  const { error } = await supabase
    .from("course_chapters")
    .update({
      difficulty: input.difficulty ?? undefined,
      lecture_done: input.lectureDone,
      revision1_done: input.revision1Done,
      revision2_done: input.revision2Done,
      revision3_done: input.revision3Done,
    })
    .eq("id", input.id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteSupabaseCourseChapter(id: string, userId: string) {
  const count = await deleteSupabaseCourseChapters([id], userId);

  if (count === 0) {
    throw new Error("Choose a valid chapter to delete.");
  }
}

export async function deleteSupabaseCourseChapters(ids: string[], userId: string) {
  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));

  if (uniqueIds.length === 0) {
    return 0;
  }

  const subjectIds = await listSubjectIdsForUser(userId);

  if (subjectIds.length === 0) {
    return 0;
  }

  const supabase = getCourseTrackClient();
  const { data, error } = await supabase
    .from("course_chapters")
    .delete()
    .in("id", uniqueIds)
    .in(
      "subject_id",
      subjectIds,
    )
    .select("id");

  if (error) {
    throw new Error(error.message);
  }

  return data?.length ?? 0;
}

export async function deleteSupabaseCourseSubject(id: string, userId: string) {
  const supabase = getCourseTrackClient();
  const { error } = await supabase
    .from("course_subjects")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }
}

async function listSubjectIdsForUser(userId: string) {
  const supabase = getCourseTrackClient();
  const { data, error } = await supabase
    .from("course_subjects")
    .select("id")
    .eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((subject) => subject.id as string);
}
