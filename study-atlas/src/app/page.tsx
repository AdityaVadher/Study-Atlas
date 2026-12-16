import { format, subDays } from "date-fns";
import {
  ArrowUpRight,
  NotebookTabs,
  Layers,
  CalendarDays,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MiniFocus } from "@/components/mini-focus";
import { getNoteResume } from "@/lib/notes-resume";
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
  const [days, counts, settings, sessions, recent] = await Promise.all([
    listSupabaseStudyDays(
      user.id,
      format(subDays(date, 370), "yyyy-MM-dd"),
      today,
    ),
    getStudyCardCounts(user.id),
    getSupabaseAppSettings(user.id),
    listSupabasePomodoroSessions(user.id, today, today),
    getNoteResume(user.id),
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
      <header className="page-heading">
        <h1 className="headline">Today</h1>
        <Link className="tool date-link" href="/calendar">
          <CalendarDays size={17} />
          {format(date, "EEEE, d MMMM")}
        </Link>
      </header>
      <div className="grid items-start gap-[var(--gutter)] md:grid-cols-[minmax(280px,1fr)_minmax(0,1.5fr)]">
        <section className="daily-actions home-actions min-w-0" aria-label="Study actions">
          <MiniFocus home hideIdle />
          {recent && (
            <Link href={recent.href} prefetch={false} title={recent.title} data-atlas-bookmark>
              <NotebookTabs />
              <span className="min-w-0">
                <small>Continue studying</small>
                <strong className="line-clamp-2 [overflow-wrap:anywhere]">{recent.title}</strong>
                {recent.page && <small>Page {recent.page}</small>}
              </span>
              <ArrowUpRight />
            </Link>
          )}
          {queue > 0 && (
            <Link href="/study/flashcards">
              <Layers />
              <span>
                <strong>Review {queue} {queue === 1 ? "card" : "cards"}</strong>
                <small>{counts.dueReviews} due · {counts.newAvailable} new</small>
              </span>
              <ArrowUpRight />
            </Link>
          )}
          {!recent && !queue && (
            <Link href="/study/notes">
              <NotebookTabs />
              <span>
                <strong>Open notes</strong>
                <small>Write a note or upload a PDF</small>
              </span>
              <ArrowUpRight />
            </Link>
          )}
          <div className="home-focus-progress grid gap-2 text-sm text-[var(--muted)]">
            <span>{minutes} of {settings.dailyFocusMinutes} min focused today</span>
            <progress
              aria-label="Focus today"
              value={Math.min(minutes, settings.dailyFocusMinutes)}
              max={settings.dailyFocusMinutes}
            />
            {counts.totalCards > 0 && !queue && <span>No cards due today</span>}
          </div>
        </section>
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
      </div>
    </AppShell>
  );
}
