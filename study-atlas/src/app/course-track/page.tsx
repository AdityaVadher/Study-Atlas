import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { AppShell } from "@/components/app-shell";
import { CourseTrackBoard } from "@/components/course-track-board";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Course Track",
  description:
    "Track private Study Atlas subjects, chapters, lectures, and revision progress.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CourseTrackPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const {
    ensureCourseTrackSeeded,
    getCachedCourseTrackPageDataForUser,
    getCourseTrackPageDataForUser,
    invalidateUserDataCache,
  } = await import("@/lib/materials");
  // First visit creates the CA Final papers once. A failure must not hide the page.
  const seeded = await ensureCourseTrackSeeded(user.id).catch((error) => {
    console.error("Course Track seed failed", error);
    return false;
  });
  if (seeded) {
    // Revalidation is not allowed while rendering, so refresh other pages' cached
    // copies once the response is out and read this page fresh.
    after(() => {
      try {
        invalidateUserDataCache(user.id);
      } catch (error) {
        console.error("Course Track cache refresh failed", error);
      }
    });
  }
  let data = seeded
    ? await getCourseTrackPageDataForUser(user.id)
    : await timed("page.courseTrack.totalData", () => getCachedCourseTrackPageDataForUser(user.id));
  // An empty cached copy may predate a seed made by another request.
  if (!seeded && data.courseTrack.stats.subjects === 0) {
    data = await getCourseTrackPageDataForUser(user.id);
  }

  return (
    <AppShell
      title="Course track keeps the syllabus honest."
      description="Add subjects and chapters, then track lectures and revision rounds without mixing them into notes or flashcards."
      badge={`${data.courseTrack.stats.completionPercent}% complete`}
    >
      <header className="page-heading"><h1 className="headline">Course Track</h1></header>
      <CourseTrackBoard data={data.courseTrack} />
      {data.courseTrack.stats.chapters > 0 && <details className="history-panels">
        <summary>Progress by difficulty</summary>
        <div className="atlas-grid mt-3">
        {(["difficult", "medium", "easy"] as const).map((level) => {
          const group = data.courseTrack.subjects
            .flatMap((s) => s.chapters)
            .filter((c) => c.difficulty === level);
          const steps = group.reduce(
            (sum, c) =>
              sum +
              [
                c.lectureDone,
                c.revision1Done,
                c.revision2Done,
                c.revision3Done,
              ].filter(Boolean).length,
            0,
          );
          return (
            <article className="surface" key={level}>
              <h2 className="capitalize">{level} chapters</h2>
              <strong className="metric">{group.length}</strong>
              <progress
                aria-label={level}
                value={steps}
                max={group.length * 4 || 1}
              />
              <small>
                {steps} of {group.length * 4} checkpoints
              </small>
            </article>
          );
        })}
      </div></details>}
    </AppShell>
  );
}
