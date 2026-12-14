import { getCurrentAccountUser } from "@/lib/auth";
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

export default async function PomodoroPage() {
  const user = await getCurrentAccountUser();
  return (
    <AppShell
      title="Pomodoro focus room."
      description="A distraction-light timer for deep study blocks, revision sprints, and clean break cycles."
      badge="Focus mode"
    >
      <StudyTabs />
      <PomodoroTimer key={user?.id} owner={user?.id ?? "guest"} />
    </AppShell>
  );
}
