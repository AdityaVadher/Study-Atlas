import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { StudyTabs } from "@/components/study-tabs";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Study",
  description: "Study Atlas workspace for course progress, notes, flashcards, focus, and past-year mapping.",
  robots: {
    index: false,
    follow: false,
  },
};

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

export default async function StudyPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedCourseTrackPageDataForUser } = await import("@/lib/materials");
  const { courseTrack } = await timed("page.study.courseTrack", () => getCachedCourseTrackPageDataForUser(user.id));
  const activeSubjects = courseTrack.subjects.slice(0, 6).map((subject) => {
    const totalSteps = subject.chapters.length * 4;
    const doneSteps = subject.chapters.reduce(
      (total, chapter) =>
        total +
        Number(chapter.lectureDone) +
        Number(chapter.revision1Done) +
        Number(chapter.revision2Done) +
        Number(chapter.revision3Done),
      0,
    );

    return {
      id: subject.id,
      name: subject.name,
      chapters: subject.chapters.length,
      percent: percent(doneSteps, totalSteps),
    };
  });

  return (
    <AppShell title="Study" description="Course progress, notes, flashcards, focus, and past-year mapping in one workspace.">
      <StudyTabs />

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <article className="rounded-[1.65rem] bg-black p-6 text-white">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-white/45">Course Progress</p>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-7xl font-black leading-none tracking-[-0.09em]">{courseTrack.stats.completionPercent}%</p>
              <p className="mt-2 text-sm font-bold text-white/58">
                {courseTrack.stats.completedSteps}/{courseTrack.stats.totalSteps || 0} study checkpoints complete
              </p>
            </div>
            <Link href="/study/course-track" className="no-control-motion rounded-full bg-white px-5 py-3 text-sm font-black text-black">
              Open Course Track
            </Link>
          </div>
          <div className="mt-6 h-3 overflow-hidden rounded-full bg-white/12">
            <div className="h-full rounded-full bg-[#18c97b]" style={{ width: `${courseTrack.stats.completionPercent}%` }} />
          </div>
        </article>

        <article className="rounded-[1.65rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[color:var(--muted)]">Workspace</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[
              ["Subjects", courseTrack.stats.subjects],
              ["Chapters", courseTrack.stats.chapters],
              ["Lectures", `${courseTrack.stats.lecturePercent}%`],
              ["Revisions", `${courseTrack.stats.revisionPercent}%`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[1rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <p className="text-2xl font-black tracking-[-0.06em]">{value}</p>
                <p className="mt-1 text-xs font-bold text-[color:var(--muted)]">{label}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        {[
          ["Notes", "Read and manage generated notes and lecture files.", "/study/notes"],
          ["Flashcards", "Review due cards and keep recall separate from reading.", "/study/flashcards"],
          ["Focus", "Run Pomodoro sessions and log deep work.", "/study/focus"],
        ].map(([title, detail, href]) => (
          <Link key={href} href={href} className="no-control-motion rounded-[1.45rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
            <h2 className="text-xl font-black tracking-[-0.05em]">{title}</h2>
            <p className="mt-2 text-sm font-semibold leading-6 text-[color:var(--muted)]">{detail}</p>
          </Link>
        ))}
      </section>

      <section className="rounded-[1.45rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-black tracking-[-0.05em]">Subject Progress</h2>
          <Link href="/study/past-papers" className="text-sm font-black text-[color:var(--accent)]">Past Year Mapping</Link>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {activeSubjects.length === 0 ? (
            <p className="rounded-[1rem] border border-dashed border-[color:var(--border-strong)] p-4 text-sm font-semibold text-[color:var(--muted)]">
              Add subjects in Course Track to populate this study overview.
            </p>
          ) : null}
          {activeSubjects.map((subject) => (
            <article key={subject.id} className="rounded-[1rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="truncate text-sm font-black">{subject.name}</h3>
                <span className="text-sm font-black">{subject.percent}%</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                <div className="h-full rounded-full bg-black dark:bg-[#18c97b]" style={{ width: `${subject.percent}%` }} />
              </div>
              <p className="mt-2 text-xs font-bold text-[color:var(--muted)]">{subject.chapters} chapters</p>
            </article>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
