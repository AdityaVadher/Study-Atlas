import Link from "next/link";
import { CalendarDays } from "lucide-react";
import {
  daysBetween,
  examLabel,
  todayInIndia,
  upcomingRevision,
} from "@/lib/study-plan";
import type { AppSettings } from "@/lib/types";

export function PlanSummary({
  settings,
  minutes,
}: {
  settings: AppSettings;
  minutes?: number;
}) {
  const plan = settings.studyPlan;
  const today = todayInIndia();
  const left = plan ? daysBetween(today, plan.examDate) : null;
  const next = plan && upcomingRevision(plan, today);
  return (
    <section className="surface flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-1 basis-56 grid gap-1">
        <h2 className="flex gap-2 items-center">
          <CalendarDays className="shrink-0" size={19} />
          {plan ? examLabel(plan) : "Study plan"}
        </h2>
        {left === null ? (
          <small>Set an exam date and schedule revisions.</small>
        ) : left < 0 ? (
          <small>Your target date has passed. Choose your next attempt.</small>
        ) : (
          <p>
            {left === 0
              ? "Exam today"
              : left === 1
                ? "1 day left"
                : left + " days left"}
            {next && <strong className="block">Revise {next.label === "Today" ? "today" : "on " + next.label}: {next.subject}</strong>}
            {!next && left > 0 && <span className="block">No revision day before the exam.</span>}
          </p>
        )}
      </div>
      {plan && minutes !== undefined && (
        <div className="grow max-w-sm basis-48">
          <small>
            Focus today · {minutes} / {settings.dailyFocusMinutes} min
          </small>
          <progress
            aria-label="Daily focus goal"
            value={Math.min(minutes, settings.dailyFocusMinutes)}
            max={settings.dailyFocusMinutes}
          />
        </div>
      )}
      <Link href="/onboarding" className="tool">
        {plan ? "Edit study plan" : "Set up plan"}
      </Link>
    </section>
  );
}
