import { FirstTour } from "@/components/first-tour";
import { addDays, format, subDays } from "date-fns";
import { ArrowRight, NotebookTabs, Layers, Star, Timer } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MiniFocus } from "@/components/mini-focus";
import { getNoteResume } from "@/lib/notes-resume";
import { AppShell } from "@/components/app-shell";
import { WeekPlanner } from "@/components/week-planner";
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
import { formatDay } from "@/lib/format-date";

export const metadata = {
  // Indexable on purpose: signed-out visitors and crawlers are sent to /account, and Google reads
  // the site's search icon from this address.
  title: "Today",
};

export default async function Home({searchParams}: {searchParams: Promise<{tour?: string}>}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const date = studyDate();
  const today = format(date, "yyyy-MM-dd");
  const end = format(addDays(date, 6), "yyyy-MM-dd");
  const [days, counts, settings, sessions, recent] = await Promise.all([
    listSupabaseStudyDays(
      user.id,
      format(subDays(date, 370), "yyyy-MM-dd"),
      end,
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
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(date, i);
    const key = format(d, "yyyy-MM-dd");
    return {
      date: key,
      label: format(d, "EEE"),
      number: format(d, "d"),
      long: format(d, "EEEE") + ", " + formatDay(d),
      days: plannerDays(
        i ? days : days.filter((day) => day.date <= today),
        key,
        today,
      ),
      sessions: i ? [] : sessions,
      revision: settings.studyPlan && revisionSubject(settings.studyPlan, key),
    };
  });
  return (
    <AppShell title="Today" description="Today’s study plan">
      {(await searchParams).tour === "1" && <FirstTour />}
      <div className="study-home folio-today">
        <header className="page-heading">
          <h1 className="headline">
            <Star aria-hidden fill="currentColor" />
            Today
          </h1>
          <Link className="date-link" href="/calendar">
            {format(date, "EEEE") + ", " + formatDay(date)}
          </Link>
        </header>
        <div className="study-agenda">
          <div className="day-desk">
            <section className="home-actions folio-card" aria-label="Study actions">
              <MiniFocus home hideIdle />
              {recent && (
                <Link
                  href={recent.href}
                  prefetch={false}
                  title={recent.title}
                  className="resume-row"
                >
                  <NotebookTabs />
                  <span className="study-row-content">
                    <small>Continue studying</small>
                    <strong className="line-clamp-2 [overflow-wrap:anywhere]">
                      {recent.title}
                    </strong>
                    {recent.page && <small>Page {recent.page}</small>}
                  </span>
                  <ArrowRight />
                </Link>
              )}
              {queue > 0 && (
                <Link href="/study/flashcards">
                  <Layers />
                  <span className="study-row-content">
                    <strong>
                      Review {queue} {queue === 1 ? "card" : "cards"}
                    </strong>
                    <small>
                      {[
                        counts.dueReviews && counts.dueReviews + " due",
                        counts.newAvailable && counts.newAvailable + " new",
                      ].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  <ArrowRight />
                </Link>
              )}
              {!recent && !queue && (
                <Link href="/study/notes">
                  <NotebookTabs />
                  <span className="study-row-content">
                    <strong>Open notes</strong>
                    <small>Write a note or upload a PDF</small>
                  </span>
                  <ArrowRight />
                </Link>
              )}
            </section>
            <div className="home-focus-progress folio-card grid gap-2 text-sm text-[var(--muted)]">
              <Link href="/study/focus" className="goal-link">
                <Timer size={18} />
                Focus today
                <ArrowRight size={15} />
              </Link>
              <span className="folio-focus-amount">
                <strong>{minutes}</strong> of {settings.dailyFocusMinutes} min logged
              </span>
              <progress
                aria-label="Focus today"
                value={Math.min(minutes, settings.dailyFocusMinutes)}
                max={settings.dailyFocusMinutes}
              />
              {counts.totalCards > 0 && !queue && (
                <span>No cards due today</span>
              )}
            </div>
            {settings.studyPlan && <PlanSummary settings={settings} />}
          </div>
          <WeekPlanner key={user.id + today} owner={user.id} week={week} />
        </div>
      </div>
    </AppShell>
  );
}
