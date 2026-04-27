import { AppShell } from "@/components/app-shell";
import { CourseTrackBoard } from "@/components/course-track-board";
import { getCourseTrackPageData } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default function CourseTrackPage() {
  const data = getCourseTrackPageData();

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
