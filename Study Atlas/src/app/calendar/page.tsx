import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { CalendarHeatmap } from "@/components/calendar-heatmap";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Review Calendar",
  description: "Track private Study Atlas revision streaks, heatmaps, XP, and planned review days.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CalendarPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedReviewCalendarDataForUser } = await import("@/lib/materials");
  const calendar = await timed("page.calendar.totalData", () => getCachedReviewCalendarDataForUser(user.id));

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
