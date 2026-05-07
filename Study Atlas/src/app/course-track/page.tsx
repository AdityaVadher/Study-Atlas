import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { CourseTrackBoard } from "@/components/course-track-board";
import { getCurrentAccountUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CourseTrackPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCourseTrackPageDataForUser } = await import("@/lib/materials");
  const data = await getCourseTrackPageDataForUser(user.id);

  return (
    <AppShell
      title="Course track keeps the syllabus honest."
      description="Add subjects and chapters, then track lectures and revision rounds without mixing them into notes or flashcards."
      badge={`${data.courseTrack.stats.completionPercent}% complete`}
    >
      <CourseTrackBoard data={data.courseTrack} />
    </AppShell>
  );
}
