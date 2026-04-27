import { AppShell } from "@/components/app-shell";
import { CalendarHeatmap } from "@/components/calendar-heatmap";
import { getReviewCalendarData } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default function CalendarPage() {
  const calendar = getReviewCalendarData();

  return (
    <AppShell
      title="A calendar that makes revision feel alive."
      description="Watch your review heatmap, streaks, XP, and weekly challenge build up as you study."
      badge={`Level ${calendar.level} · ${calendar.currentStreak} day streak`}
    >
      <CalendarHeatmap calendar={calendar} interactive />
    </AppShell>
  );
}
