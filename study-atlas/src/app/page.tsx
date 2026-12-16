import { format, subDays } from "date-fns";
import {
  ArrowUpRight,
  Timer,
  NotebookTabs,
  Layers,
  CalendarDays,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DayPlanner } from "@/components/day-planner";
import { PlanSummary } from "@/components/plan-summary";
import { getCurrentAccountUser } from "@/lib/auth";
import { plannerDays } from "@/lib/planner";
import { getStudyCardCounts } from "@/lib/study-cards";
import { studyDate } from "@/lib/study-date";
import { revisionSubject } from "@/lib/study-plan";
import {
  getSupabaseAppSettings,
  listSupabasePomodoroSessions,
  listSupabaseStudyDays,
} from "@/lib/supabase-productivity";

export const metadata = {
  title: "Home",
  robots: { index: false, follow: false },
};

export default async function Home() {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const date = studyDate();
  const today = format(date, "yyyy-MM-dd");
  const [days, counts, settings, sessions] = await Promise.all([
    listSupabaseStudyDays(
      user.id,
      format(subDays(date, 370), "yyyy-MM-dd"),
      today,
    ),
    getStudyCardCounts(user.id),
    getSupabaseAppSettings(user.id),
    listSupabasePomodoroSessions(user.id, today, today),
  ]);
  const minutes = sessions.reduce(
    (sum, session) => sum + session.focusMinutes,
    0,
  );
  const queue = counts.dueToday;
  const revision =
    settings.studyPlan && revisionSubject(settings.studyPlan, today);
  return (
    <AppShell title="Home" description="Today’s study plan">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="headline">Today</h1>
        <Link className="tool" href="/calendar">
          <CalendarDays size={17} />
          {format(date, "EEEE, d MMMM")}
        </Link>
      </header>
      <div className="grid items-start gap-[var(--gutter)] md:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <div className="grid min-w-0 gap-[var(--gutter)]">
          <section className="surface">
            {revision && (
              <p className="mb-3 text-sm font-semibold text-[var(--highlight)]">
                Revision today · {revision}
              </p>
            )}
            <DayPlanner
              sessions={sessions}
              key={user.id + today}
              owner={user.id}
              date={today}
              today={today}
              days={plannerDays(days, today, today)}
            />
            <Link className="tool mt-4" href="/calendar">
              Open calendar <ArrowUpRight size={16} />
            </Link>
          </section>
          {settings.studyPlan && <PlanSummary settings={settings} />}
        </div>
        <section
          className="daily-actions home-actions"
          aria-label="Study actions"
        >
          <Link href="/study/flashcards">
            <Layers />
            <span>
              <strong>
                {queue
                  ? "Review " + queue + (queue === 1 ? " card" : " cards")
                  : counts.totalCards
                    ? "Flashcards"
                    : "Create your first card"}
              </strong>
              <small>
                {counts.totalCards
                  ? counts.dueReviews + " due · " + counts.newAvailable + " new"
                  : "Write a question or import a deck"}
              </small>
            </span>
            <ArrowUpRight />
          </Link>
          <Link href="/study/focus">
            <Timer />
            <span>
              <strong>Start focus</strong>
              <small>
                {minutes} of {settings.dailyFocusMinutes} min today
              </small>
              <progress
                aria-label="Focus today"
                value={Math.min(minutes, settings.dailyFocusMinutes)}
                max={settings.dailyFocusMinutes}
              />
            </span>
            <ArrowUpRight />
          </Link>
          <Link href="/study/notes">
            <NotebookTabs />
            <span>
              <strong>Open notes</strong>
              <small>Folders, notebooks and PDFs</small>
            </span>
            <ArrowUpRight />
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
