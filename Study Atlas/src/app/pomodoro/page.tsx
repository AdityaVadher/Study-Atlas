import { AppShell } from "@/components/app-shell";
import { PomodoroTimer } from "@/components/pomodoro-timer";

export default function PomodoroPage() {
  return (
    <AppShell
      title="Pomodoro focus room."
      description="A distraction-light timer for deep study blocks, revision sprints, and clean break cycles."
      badge="Focus mode"
    >
      <PomodoroTimer />
    </AppShell>
  );
}
