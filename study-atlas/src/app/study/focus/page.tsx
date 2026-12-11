import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { PomodoroTimer } from "@/components/pomodoro-timer";
import { StudyTabs } from "@/components/study-tabs";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pomodoro Timer",
  description: "A focused Pomodoro timer for study sessions, revision sprints, and clean break cycles.",
  alternates: {
    canonical: absoluteUrl("/pomodoro"),
  },
};

export default function PomodoroPage() {
  return (
    <AppShell
      title="Pomodoro focus room."
      description="A distraction-light timer for deep study blocks, revision sprints, and clean break cycles."
      badge="Focus mode"
    >
      <StudyTabs />
      <PomodoroTimer />
    </AppShell>
  );
}
