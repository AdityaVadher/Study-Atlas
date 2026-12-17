import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";

export { isCorrectOption } from "@/lib/exam-answer";

const PAGE_SIZE = 1000;

export type QuestionChapter = {
  id: string;
  number: string;
  title: string;
  descriptive: number;
  mcq: number;
};

export type QuestionSubject = {
  id: string;
  code: string;
  name: string;
  descriptive: number;
  mcq: number;
  chapters: QuestionChapter[];
};

export type ExamQuestion = {
  id: string;
  kind: "descriptive" | "mcq";
  sourceLabel: string;
  number: string;
  topic: string;
  body: string;
  answer: string;
  options: string[];
  correctOption: string | null;
  sourceUrl: string | null;
  /** The paper in Study Atlas's own reader, at the question's page when known. */
  paperHref: string | null;
  caseId: string | null;
};

export type ExamCase = { id: string; title: string; body: string };

export type ChapterQuestions = {
  subject: { id: string; code: string; name: string };
  chapter: { id: string; number: string; title: string };
  questions: ExamQuestion[];
  cases: ExamCase[];
};

function client() {
  const supabase = createSupabaseAdminClient();
  if (!supabase) throw new Error("Supabase admin client is not configured.");
  return supabase;
}

/** Subjects of published courses with their chapters, each carrying question counts. */
export async function listQuestionSubjects(courseSlug = "ca-final"): Promise<QuestionSubject[]> {
  const supabase = client();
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

  const subjectIds = subjects.map((row) => row.id as string);
  const { data: chapters, error: chapterError } = await supabase
    .from("catalog_chapters")
    .select("id,subject_id,number,title,sort_order")
    .in("subject_id", subjectIds)
    .order("sort_order")
    .order("number");
  if (chapterError) throw new Error(chapterError.message);

  // Only light columns, paged past the 1000-row API cap.
  const counts = new Map<string, { descriptive: number; mcq: number }>();
  const subjectCounts = new Map<string, { descriptive: number; mcq: number }>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id,subject_id,chapter_id,kind")
      .in("subject_id", subjectIds)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const kind = row.kind === "mcq" ? "mcq" : "descriptive";
      const subjectTotal = subjectCounts.get(row.subject_id) ?? { descriptive: 0, mcq: 0 };
      subjectTotal[kind] += 1;
      subjectCounts.set(row.subject_id, subjectTotal);
      if (row.chapter_id) {
        const chapterTotal = counts.get(row.chapter_id) ?? { descriptive: 0, mcq: 0 };
        chapterTotal[kind] += 1;
        counts.set(row.chapter_id, chapterTotal);
      }
    }
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }

  return subjects.map((subject) => {
    const total = subjectCounts.get(subject.id) ?? { descriptive: 0, mcq: 0 };
    return {
      id: subject.id,
      code: subject.code,
      name: subject.name,
      ...total,
      chapters: (chapters ?? [])
        .filter((chapter) => chapter.subject_id === subject.id)
        .map((chapter) => ({
          id: chapter.id,
          number: chapter.number,
          title: chapter.title,
          ...(counts.get(chapter.id) ?? { descriptive: 0, mcq: 0 }),
        })),
    };
  });
}

/** One chapter's questions and the case scenarios its MCQs belong to. */
export async function getChapterQuestions(chapterId: string): Promise<ChapterQuestions | null> {
  const supabase = client();
  const { data: chapter, error: chapterError } = await supabase
    .from("catalog_chapters")
    .select("id,number,title,subject_id,catalog_subjects(id,code,name,course_id,courses(is_published))")
    .eq("id", chapterId)
    .maybeSingle();
  if (chapterError) throw new Error(chapterError.message);
  const subjectRaw = chapter?.catalog_subjects as unknown;
  const subject = (Array.isArray(subjectRaw) ? subjectRaw[0] : subjectRaw) as
    | { id: string; code: string; name: string; courses: { is_published: boolean } | { is_published: boolean }[] | null }
    | null
    | undefined;
  const course = Array.isArray(subject?.courses) ? subject?.courses[0] : subject?.courses;
  if (!chapter || !subject || !course?.is_published) return null;

  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id,kind,source_label,number,topic,body,answer,options,correct_option,source_url,document_id,document_page,case_id,sort_order")
      .eq("chapter_id", chapterId)
      .order("sort_order")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }

  const questions: ExamQuestion[] = rows.map((row) => ({
    id: String(row.id),
    kind: row.kind === "mcq" ? "mcq" : "descriptive",
    sourceLabel: String(row.source_label ?? ""),
    number: String(row.number ?? ""),
    topic: String(row.topic ?? ""),
    body: String(row.body ?? ""),
    answer: String(row.answer ?? ""),
    options: Array.isArray(row.options) ? row.options.map(String) : [],
    correctOption: (row.correct_option as string | null) ?? null,
    sourceUrl: (row.source_url as string | null) ?? null,
    paperHref: row.document_id
      ? `/study/files/${row.document_id}${row.document_page ? `?page=${row.document_page}` : ""}`
      : null,
    caseId: (row.case_id as string | null) ?? null,
  }));

  const caseIds = [...new Set(questions.map((question) => question.caseId).filter((id): id is string => Boolean(id)))];
  let cases: ExamCase[] = [];
  if (caseIds.length) {
    const { data, error } = await supabase.from("exam_cases").select("id,title,body").in("id", caseIds);
    if (error) throw new Error(error.message);
    cases = (data ?? []).map((row) => ({ id: row.id, title: row.title ?? "", body: row.body ?? "" }));
  }

  return {
    subject: { id: subject.id, code: subject.code, name: subject.name },
    chapter: { id: chapter.id, number: chapter.number, title: chapter.title },
    questions,
    cases,
  };
}
