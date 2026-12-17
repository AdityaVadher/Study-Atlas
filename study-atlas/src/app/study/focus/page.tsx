import { format, subDays } from "date-fns";
import { getNoteResume } from "@/lib/notes-resume";
import { planSubjects } from "@/lib/study-subjects";
import { studyDate } from "@/lib/study-date";
import { plannerDays } from "@/lib/planner";
import {
  listSupabaseStudyDays,
  getSupabaseAppSettings,
} from "@/lib/supabase-productivity";
import { revisionSubject, todayInIndia } from "@/lib/study-plan";
import { getCurrentAccountUser } from "@/lib/auth";
import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { PomodoroTimer } from "@/components/pomodoro-timer";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Focus",
  description:
    "A focus timer for study sessions, revision sprints and clean break cycles.",
  alternates: {
    canonical: absoluteUrl("/pomodoro"),
  },
};

export default async function PomodoroPage() {
  const user = await getCurrentAccountUser();
  const today = todayInIndia();
  const [settings, days, recent] = user
    ? await Promise.all([
        getSupabaseAppSettings(user.id),
        // Keep the last reading location linked to this study session.
        listSupabaseStudyDays(
          user.id,
          format(subDays(studyDate(), 370), "yyyy-MM-dd"),
          today,
        ),
        getNoteResume(user.id),
      ])
    : [null, [], null];
  const plan = settings?.studyPlan;
  const tasks = plannerDays(days, today, today).flatMap((day) =>
    day.tasks
      .filter(
        (t) => !t.completed && (!day.openIds || day.openIds.includes(t.id)),
      )
      .map((t) => ({ date: day.date, id: t.id, text: t.text })),
  );
  const subject = plan && revisionSubject(plan, todayInIndia());
  return (
    <AppShell
      signedOut={!user}
      title="Focus room."
      description="A distraction-light timer for deep study blocks, revision sprints, and clean break cycles."
      badge="Focus mode"
    >
      <PomodoroTimer
        tasks={tasks}
        recent={recent}
        subjects={planSubjects(plan?.subjects)}
        subject={subject}
        key={user?.id}
        owner={user?.id ?? "guest"}
      />
    </AppShell>
  );
}
