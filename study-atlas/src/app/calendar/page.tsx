import { DayPlanner } from "@/components/day-planner";
import { plannerDays } from "@/lib/planner";
import { revisionSubject, examLabel, daysBetween } from "@/lib/study-plan";
import { studyDate } from "@/lib/study-date";
import type { Metadata } from "next";
import { addDays, format, startOfMonth, subMonths } from "date-fns";
import { X } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";
import {
  analysisHrefWithState,
  compact,
  emptyActivityDay,
  formatHoursFromMinutes,
  nextMonthStart,
  Panel,
  PeriodModePill,
  PeriodPager,
  studyPeriod,
} from "@/components/activity-trends";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendar",
  description: "Plan tasks, focus time and revisions.",
  robots: {
    index: false,
    follow: false,
  },
};

function heatClass(value: number, isFuture = false) {
  const base = "border border-[var(--border-soft)]";
  if (isFuture) return `${base} bg-[var(--panel)] text-[var(--foreground)]`;
  if (value >= 75)
    return `${base} bg-[color:var(--chart-primary,#18c97b)] text-black`;
  if (value >= 45)
    return `${base} bg-[color:var(--chart-primary-mid,#54d695)] text-black`;
  if (value > 0)
    return `${base} bg-[color:var(--chart-primary-soft,#c9f7df)] text-black`;
  return `${base} bg-[var(--panel)] text-[var(--foreground)]`;
}

function calendarHref(
  month: Date,
  week: Date,
  options: { day?: string | null } = {},
) {
  const query = new URLSearchParams({
    month: format(month, "yyyy-MM"),
    week: format(week, "yyyy-MM-dd"),
  });
  if (options.day) query.set("day", options.day);
  return "/calendar?" + query.toString();
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams?: Promise<{
    month?: string;
    week?: string;
    day?: string;
  }>;
}) {
  const params = await searchParams;
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedAnalysisPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.analysis.totalData", () =>
    getCachedAnalysisPageDataForUser(user.id),
  );
  const calendar = data.calendar;
  const settings = data.settings;

  const {
    today,
    selectedMonthStart,
    selectedWeekStart,
    activityByDate,
    monthDays,
    monthLength,
    weekDays,
    selectedWeekFocus,
    selectedMonthFocus,
  } = studyPeriod(data, params ?? {});
  const selectedDayParam =
    params?.day &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.day) &&
    Number.isFinite(Date.parse(params.day)) &&
    new Date(params.day).toISOString().startsWith(params.day)
      ? params.day
      : null;
  const selectedDayKey = selectedDayParam ?? format(today, "yyyy-MM-dd");
  const selectedDay =
    activityByDate.get(selectedDayKey) ?? emptyActivityDay(selectedDayKey);
  const selectedStudyDay = calendar.studyDays.find(
    (day) => day.date === selectedDayKey,
  );
  const todayKey = format(today, "yyyy-MM-dd");
  const planner =
    daysBetween(todayKey, selectedDayKey) >= -370 &&
    daysBetween(todayKey, selectedDayKey) <= 365 ? (
      <DayPlanner
        sessions={calendar.pomodoro.sessions}
        key={user.id + selectedDayKey}
        owner={user.id}
        today={todayKey}
        date={selectedDayKey}
        days={plannerDays(calendar.studyDays, selectedDayKey, todayKey)}
      />
    ) : (
      <p>Choose a date within one year of today to edit tasks.</p>
    );
  const selectedDayAchievement =
    selectedStudyDay?.studied?.trim() || "No study log yet";
  const selectedDayTasks = selectedStudyDay?.tasks ?? [];
  const selectedDaySessions = calendar.pomodoro.sessions.filter(
    (session) =>
      format(studyDate(new Date(session.completedAt)), "yyyy-MM-dd") ===
      selectedDayKey,
  );
  const plan = settings.studyPlan;
  const countdown = plan && daysBetween(todayKey, plan.examDate);
  const goals = [
    {
      label: "Today",
      minutes: activityByDate.get(todayKey)?.focusMinutes ?? 0,
      days: 1,
    },
    {
      label: "Week of " + format(selectedWeekStart, "d MMM"),
      minutes: selectedWeekFocus,
      days: 7,
      hours: settings.weeklyFocusHours,
    },
    {
      label: format(selectedMonthStart, "MMMM yyyy"),
      minutes: selectedMonthFocus,
      days: monthLength,
      hours: settings.monthlyFocusHours,
    },
  ];
  const currentMonthStart = startOfMonth(today);
  const monthPager = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <PeriodModePill active="Month" />
      <PeriodPager
        previousHref={calendarHref(
          subMonths(selectedMonthStart, 1),
          selectedWeekStart,
          {
            day: null,
          },
        )}
        currentHref={calendarHref(currentMonthStart, selectedWeekStart, {
          day: null,
        })}
        nextHref={calendarHref(
          nextMonthStart(selectedMonthStart),
          selectedWeekStart,
          {
            day: null,
          },
        )}
        currentLabel="Current"
      />
    </div>
  );
  const closeSelectedDayHref = calendarHref(
    selectedMonthStart,
    selectedWeekStart,
    {
      day: null,
    },
  );

  return (
    <>
      <AppShell
        title="Calendar"
        description="Visual study analytics for recall, focus, course progress, and exam readiness."
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="headline">Calendar</h1>
          {plan && countdown !== undefined ? (
            <strong>
              {countdown < 0
                ? "Exam passed"
                : countdown === 0
                  ? "Exam today"
                  : countdown === 1
                    ? "Exam tomorrow"
                    : countdown + " days to exam"}
              {" · "}
              {format(new Date(plan.examDate + "T00:00:00"), "d MMM yyyy")}
            </strong>
          ) : (
            <Link className="tool" href="/onboarding">
              Set exam date
            </Link>
          )}
        </div>
        <div className="grid items-start gap-4 min-[800px]:grid-cols-[1fr_1.1fr]">
          <div className="grid min-w-0 gap-4">
            <section className="surface min-w-0">
              {!selectedDayParam ? planner : <h2>Daily plan</h2>}
              <Link className="action mt-3 mr-2" href="/study/focus">
                Start focus
              </Link>
              <Link
                className="tool mt-3"
                href={calendarHref(selectedMonthStart, selectedWeekStart, {
                  day: format(addDays(today, 1), "yyyy-MM-dd"),
                })}
              >
                Plan tomorrow
              </Link>
            </section>
            <section className="surface grid gap-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h2>Focus targets</h2>
                <Link className="tool" href="/account#targets">
                  Edit targets
                </Link>
              </div>
              {goals.map(({ label, minutes, days, hours }) => {
                const target = hours
                  ? hours * 60
                  : settings.dailyFocusMinutes * days;
                return (
                  <div key={label} className="grid gap-1 text-sm">
                    <div className="flex flex-wrap justify-between gap-1">
                      <strong>{label}</strong>
                      <span>
                        {formatHoursFromMinutes(minutes)} of{" "}
                        {formatHoursFromMinutes(target)}
                      </span>
                    </div>
                    <progress
                      className="w-full h-2 accent-[var(--accent)]"
                      aria-label={label}
                      value={Math.min(minutes, target)}
                      max={target}
                    />
                  </div>
                );
              })}
            </section>
          </div>
          <Panel
            title={format(selectedMonthStart, "MMMM yyyy")}
            className="calendar-month"
            action={monthPager}
          >
            <div className="grid grid-cols-7 gap-1 lg:gap-2">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <span key={d} className="text-center text-xs text-muted pb-2">
                  {d}
                </span>
              ))}
              {Array.from(
                { length: (selectedMonthStart.getDay() + 6) % 7 },
                (_, i) => (
                  <span key={i} />
                ),
              )}
              {monthDays.map((day) => {
                const score =
                  day.reviews * 8 + day.focusMinutes + day.tasksDone * 15;
                const dayDate = new Date(`${day.date}T00:00:00`);
                const isFuture = dayDate > today;
                const isSelected = day.date === selectedDayKey;
                return (
                  <Link
                    key={day.date}
                    title={`${day.date}: ${day.reviews} reviews, ${day.focusMinutes}m focus`}
                    href={calendarHref(selectedMonthStart, selectedWeekStart, {
                      day: day.date,
                    })}
                    scroll={false}
                    prefetch={false}
                    aria-label={format(dayDate, "d MMMM yyyy")}
                    aria-current={day.date === todayKey ? "date" : undefined}
                    className={`group grid min-w-0 min-h-11 place-items-center rounded-lg text-sm font-semibold transition duration-100 hover:-translate-y-0.5 hover:border-black/20 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_16px_36px_rgba(31,50,48,0.13)] ${
                      isSelected
                        ? "outline outline-2 -outline-offset-2 outline-black/28 dark:outline-white/30"
                        : ""
                    } ${heatClass(score, isFuture)}`}
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full">
                      {format(dayDate, "d")}
                    </span>
                  </Link>
                );
              })}
            </div>
          </Panel>
        </div>
        {plan && (
          <section className="surface">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2>Revision schedule</h2>
                <small>
                  {examLabel(plan)} · {settings.dailyFocusMinutes} min daily
                  goal
                </small>
              </div>
              <Link className="tool" href="/onboarding">
                Edit study plan
              </Link>
            </div>
            <div className="grid gap-2 mt-3 sm:grid-cols-2 lg:grid-cols-4">
              {weekDays.map((day) => {
                const subject = revisionSubject(plan, day.date);
                const exam = day.date === plan.examDate;
                if (!subject && !exam) return null;
                return (
                  <Link
                    key={day.date}
                    className="rounded-xl bg-[var(--accent-soft)] p-3 grid gap-1 content-start"
                    href={calendarHref(selectedMonthStart, selectedWeekStart, {
                      day: day.date,
                    })}
                  >
                    <small>
                      {format(new Date(day.date + "T00:00:00"), "EEE, d MMM")}
                    </small>
                    <strong>{exam ? "Exam day" : subject}</strong>
                    <small>{day.focusMinutes} min logged</small>
                  </Link>
                );
              })}
              {!weekDays.some(
                (day) =>
                  revisionSubject(plan, day.date) || day.date === plan.examDate,
              ) && (
                <small className="col-span-full">
                  No revision scheduled for this week.
                </small>
              )}
            </div>
          </section>
        )}
        <Link
          href={analysisHrefWithState(selectedMonthStart, selectedWeekStart)}
          className="tool justify-self-start"
        >
          Focus and review trends
        </Link>
      </AppShell>

      {selectedDayParam ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#e7f1ef]/72 p-4 dark:bg-black/65"
        >
          <Link
            href={closeSelectedDayHref}
            scroll={false}
            prefetch
            className="absolute inset-0 cursor-default"
            aria-label="Close selected day analysis"
          />
          <article className="relative z-10 flex max-h-[min(720px,calc(100dvh-2rem))] w-full max-w-2xl flex-col overflow-hidden rounded-[1.35rem] border border-black/10 bg-white text-black shadow-[0_24px_70px_rgba(31,50,48,0.20)] ring-1 ring-white/80 dark:border-white/15 atlas-detail dark:shadow-[0_24px_70px_rgba(0,0,0,0.32)]">
            <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-black/8 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--text-muted-strong,#687875)]">
                  Selected day
                </p>
                <h3 className="mt-1 text-2xl font-black tracking-[-0.075em] sm:text-3xl">
                  {format(
                    new Date(`${selectedDayKey}T00:00:00`),
                    "d MMMM yyyy",
                  )}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-2 text-xs font-black ${selectedStudyDay?.completed ? "bg-[color:var(--chart-primary,#18c97b)] text-black" : "bg-black/6 text-black dark:bg-white/10 dark:text-white"}`}
                >
                  {selectedStudyDay?.completed
                    ? "Target completed"
                    : "Open day"}
                </span>
                <Link
                  href={closeSelectedDayHref}
                  scroll={false}
                  prefetch
                  className="grid h-10 w-10 place-items-center rounded-full border border-black/10 bg-white text-black transition hover:bg-[#f7fbfa]"
                  aria-label="Close selected day analysis"
                >
                  <X className="h-5 w-5" />
                </Link>
              </div>
            </header>

            <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  [
                    "Focus",
                    `${selectedDay.focusMinutes}m`,
                    `${selectedDaySessions.length} sessions`,
                  ],
                  [
                    "Reviews",
                    compact(selectedDay.reviews),
                    selectedDay.rating
                      ? `${selectedDay.rating.toFixed(1)} avg rating`
                      : "No rating",
                  ],
                  [
                    "Tasks",
                    `${selectedDayTasks.filter((task) => task.completed).length}/${selectedDayTasks.length}`,
                    "completed",
                  ],
                  [
                    "Achievement",
                    selectedStudyDay?.completed ? "Done" : "Pending",
                    selectedDayAchievement,
                  ],
                ].map(([label, value, detail]) => (
                  <div
                    key={label}
                    className="rounded-[0.95rem] border border-black/8 bg-[#f7fbfa] p-3.5"
                  >
                    <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[color:var(--text-muted-strong,#687875)]">
                      {label}
                    </p>
                    <p className="mt-2 text-2xl font-black tracking-[-0.07em]">
                      {value}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs font-bold leading-5 text-[color:var(--text-muted-strong,#687875)]">
                      {detail}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-5">{planner}</div>
            </div>
          </article>
        </div>
      ) : null}
    </>
  );
}
