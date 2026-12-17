import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { QuestionsChapter } from "@/components/questions-chapter";
import { getCurrentAccountUser } from "@/lib/auth";
import { getChapterQuestions, listQuestionSubjects } from "@/lib/exam-questions";

import "@/components/questions.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Questions",
  description: "Past-paper questions and MCQs by subject and chapter.",
  robots: { index: false, follow: false },
};

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams?: Promise<{ subject?: string | string[]; chapter?: string | string[] }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");

  const params = await searchParams;
  const subjectCode = Array.isArray(params?.subject) ? params?.subject[0] : params?.subject;
  const chapterId = Array.isArray(params?.chapter) ? params?.chapter[0] : params?.chapter;

  const subjects = await listQuestionSubjects();
  const subject = subjects.find((item) => item.code === subjectCode);

  if (chapterId) {
    const data = await getChapterQuestions(chapterId);
    if (data) {
      return (
        <AppShell title={data.chapter.title} description={`${data.subject.name} · chapter ${data.chapter.number}`}>
          <nav className="questions-crumbs" aria-label="Breadcrumb">
            <Link href="/study/questions">Questions</Link>
            <span aria-hidden> / </span>
            <Link href={`/study/questions?subject=${encodeURIComponent(data.subject.code)}`}>{data.subject.code}</Link>
          </nav>
          <QuestionsChapter key={data.chapter.id} data={data} />
        </AppShell>
      );
    }
  }

  return (
    <AppShell
      title="Questions from the papers."
      description="Past-paper and RTP questions with ICAI answers, plus MCQs, by subject and chapter."
    >
      {subjects.length === 0 ? (
        <p className="questions-empty">No question bank is published yet.</p>
      ) : !subject ? (
        <ul className="questions-grid" aria-label="Subjects">
          {subjects.map((item) => (
            <li key={item.id}>
              <Link className="questions-card" href={`/study/questions?subject=${encodeURIComponent(item.code)}`}>
                <strong>{item.code}</strong>
                <span>{item.name}</span>
                <small>
                  {item.descriptive} past-paper · {item.mcq} MCQ
                </small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <nav className="questions-crumbs" aria-label="Breadcrumb">
            <Link href="/study/questions">Questions</Link>
            <span aria-hidden> / </span>
            <span aria-current="page">{subject.name}</span>
          </nav>
          <ul className="questions-list" aria-label={`${subject.name} chapters`}>
            {subject.chapters.map((chapter) => (
              <li key={chapter.id}>
                <Link className="questions-card" href={`/study/questions?chapter=${chapter.id}`}>
                  <strong>
                    {chapter.number}. {chapter.title}
                  </strong>
                  <small>
                    {chapter.descriptive} past-paper · {chapter.mcq} MCQ
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </AppShell>
  );
}
