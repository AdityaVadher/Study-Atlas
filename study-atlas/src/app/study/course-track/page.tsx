import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { CourseTrackBoard } from "@/components/course-track-board";
import { StudyTabs } from "@/components/study-tabs";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Course Track",
  description: "Track private Study Atlas subjects, chapters, lectures, and revision progress.",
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

  const { getCachedCourseTrackPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.courseTrack.totalData", () => getCachedCourseTrackPageDataForUser(user.id));

  return (
    <AppShell
      title="Course track keeps the syllabus honest."
      description="Add subjects and chapters, then track lectures and revision rounds without mixing them into notes or flashcards."
      badge={`${data.courseTrack.stats.completionPercent}% complete`}
    >
      <StudyTabs />
      <CourseTrackBoard data={data.courseTrack} />
    </AppShell>
  );
}
