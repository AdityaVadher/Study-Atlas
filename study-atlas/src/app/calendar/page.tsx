import { DayPlanner } from "@/components/day-planner";
import { plannerDays } from "@/lib/planner";
import { revisionSubject, examLabel, daysBetween } from "@/lib/study-plan";
import { DayDialog } from "@/components/day-dialog";
import type { Metadata } from "next";
import { addDays, format, startOfMonth, subMonths } from "date-fns";
import { CalendarDays, Flag, Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { formatDay } from "@/lib/format-date";
import { timed } from "@/lib/perf";
import {
  analysisHrefWithState,
  formatHoursFromMinutes,
  nextMonthStart,
  Panel,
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
    return `${base} bg-[var(--heat-3)] text-[var(--panel-strong)]`;
  if (value >= 45)
    return `${base} bg-[var(--heat-2)] text-[var(--foreground)]`;
  if (value > 0)
    return `${base} bg-[var(--heat-1)] text-[var(--foreground)]`;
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

  const selectedDayParam =
    params?.day &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.day) &&
    Number.isFinite(Date.parse(params.day)) &&
    new Date(params.day).toISOString().startsWith(params.day)
      ? params.day
      : null;
  const {
    today,
    selectedMonthStart,
    selectedWeekStart,
    activityByDate,
    monthDays,
    monthLength,
    selectedWeekFocus,
    selectedMonthFocus,
  } = studyPeriod(data, {
    ...params,
    month: params?.month ?? selectedDayParam?.slice(0, 7),
    week: params?.week ?? selectedDayParam ?? undefined,
  });
  const selectedDayKey = selectedDayParam ?? format(today, "yyyy-MM-dd");
  const selectedDay = activityByDate.get(selectedDayKey);
  const plans = new Map(calendar.studyDays.map((day) => [day.date, day]));
  const selectedStudyDay = plans.get(selectedDayKey);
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
  const plan = settings.studyPlan;
  const isPast = selectedDayKey < todayKey;
  const isToday = selectedDayKey === todayKey;
  const revision = plan && revisionSubject(plan, selectedDayKey);
  const progress = selectedDay && (
    <section className="grid gap-2 rounded-xl bg-[var(--panel)] p-3 text-sm">
      <h3 className="font-semibold">{isToday ? "Progress today" : "Study history"}</h3>
      <dl className="grid gap-1">
        <div className="flex flex-wrap justify-between gap-x-2">
          <dt>Focus logged</dt>
          <dd>
            {selectedDay.focusMinutes} min · {selectedDay.sessions}{" "}
            {selectedDay.sessions === 1 ? "session" : "sessions"}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-2">
          <dt>Card reviews</dt>
          <dd>
            {selectedDay.reviews}
            {selectedDay.rating > 0 && " · " + selectedDay.rating.toFixed(1) + " avg rating"}
          </dd>
        </div>
        {!!selectedStudyDay?.tasks.length && (
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt>Tasks on this date</dt>
            <dd>{selectedDay.tasksDone} of {selectedStudyDay.tasks.length} done</dd>
          </div>
        )}
      </dl>
      {selectedStudyDay?.studied?.trim() && (
        <p>Study log: {selectedStudyDay.studied}</p>
      )}
    </section>
  );
  const countdown = plan && daysBetween(todayKey, plan.examDate);
  const goals = [
    {
      label: "Today",
      minutes: activityByDate.get(todayKey)?.focusMinutes ?? 0,
      days: 1,
    },
    {
      label: "Week of " + formatDay(selectedWeekStart),
      minutes: selectedWeekFocus,
      days: 7,
      hours: settings.weeklyFocusHours,
    },
    {
      label: format(selectedMonthStart, "MMM yyyy"),
      minutes: selectedMonthFocus,
      days: monthLength,
      hours: settings.monthlyFocusHours,
    },
  ];
  const currentMonthStart = startOfMonth(today);
  const revisionStrip = Array.from({ length: 7 }, (_, i) => {
    const date = format(addDays(today, i), "yyyy-MM-dd");
    return {
      date,
      focusMinutes: activityByDate.get(date)?.focusMinutes ?? 0,
    };
  });
  const monthPager = (
    <nav aria-label="Calendar month" className="flex flex-wrap items-center gap-1">
      <Link
        href={calendarHref(subMonths(selectedMonthStart, 1), selectedWeekStart)}
        scroll={false}
        aria-label="Previous month"
        className="grid size-11 place-items-center rounded-lg hover:bg-[var(--accent-soft)]"
      >
        <ChevronLeft size={18} />
      </Link>
      <Link
        href={calendarHref(currentMonthStart, today)}
        className="tool"
        scroll={false}
      >
        This month
      </Link>
      <Link
        href={calendarHref(nextMonthStart(selectedMonthStart), selectedWeekStart)}
        scroll={false}
        aria-label="Next month"
        className="grid size-11 place-items-center rounded-lg hover:bg-[var(--accent-soft)]"
      >
        <ChevronRight size={18} />
      </Link>
    </nav>
  );
  const closeSelectedDayHref = calendarHref(
    selectedMonthStart,
    selectedWeekStart,
    {
      day: null,
    },
  );

  return (
    <AppShell
      title="Calendar"
      description="Plan study tasks and revisions, and review logged focus time."
    >
      <div className="folio-calendar">
        <div className="page-heading">
          <h1 className="headline"><CalendarDays aria-hidden />Calendar</h1>
          {plan && countdown !== undefined ? (
            <strong>
              {countdown < 0
                ? "Past exam"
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
        <div className="calendar-layout">
          <Panel
            title={format(selectedMonthStart, "MMMM yyyy")}
            className="calendar-month folio-card min-w-0"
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
                const isFuture = day.date > todayKey;
                const isSelected = day.date === selectedDayParam;
                const todayCell = day.date === todayKey;
                const count = plans.get(day.date)?.tasks.length ?? 0;
                const exam = plan?.examDate === day.date;
                const revisionLabel = plan && !exam && day.date >= todayKey && revisionSubject(plan, day.date);
                const dateLabel = [
                  format(dayDate, "d MMMM yyyy"),
                  todayCell && "Today",
                  exam && "Exam day",
                  revisionLabel && "Revision: " + revisionLabel,
                  isSelected && "Selected",
                  count > 0 && count + (count === 1 ? " task" : " tasks"),
                  activityByDate.has(day.date) &&
                    day.focusMinutes + " min logged, " + day.reviews + " reviews",
                ].filter(Boolean).join(", ");
                return (
                  <Link
                    key={day.date}
                    id={"day-" + day.date}
                    title={dateLabel}
                    aria-haspopup="dialog"
                    href={calendarHref(selectedMonthStart, selectedWeekStart, {
                      day: day.date,
                    })}
                    scroll={false}
                    prefetch={false}
                    aria-label={dateLabel}
                    data-selected={isSelected}
                    data-activity={score > 0 && !isFuture ? "recorded" : undefined}
                    aria-current={todayCell ? "date" : undefined}
                    className={`relative grid min-w-0 min-h-11 place-items-center rounded-lg text-sm font-semibold hover:border-current ${heatClass(score, isFuture)}`}
                  >
                    <span>
                      {format(dayDate, "d")}
                    </span>
                    {isSelected && <Check aria-hidden size={12} className="absolute top-0.5 right-0.5" />}
                    {exam && <Flag aria-hidden size={11} fill="currentColor" className="absolute top-1 left-1" />}
                    <span className="date-marks" aria-hidden>
                      {count > 0 && <i />}
                      {revisionLabel && <i className="date-revision" />}
                    </span>
                  </Link>
                );
              })}
            </div>
            <div className="calendar-key">
              <span><i />Tasks</span>
              {plan && <span><i className="date-revision" />Revision</span>}
              {plan && <span><Flag size={12} fill="currentColor" aria-hidden />Exam</span>}
              <span><i className="date-activity" />Study activity</span>
            </div>
          </Panel>
          <div className="grid min-w-0 gap-4">
            <section className="surface folio-card min-w-0">
              {!selectedDayParam ? planner : <h2>Daily plan</h2>}
              <Link className="tool mt-3 mr-2" href="/study/focus">
                Open Focus
              </Link>
              <Link
                className="tool mt-3"
                aria-haspopup="dialog"
                scroll={false}
                href={calendarHref(selectedMonthStart, selectedWeekStart, {
                  day: format(addDays(today, 1), "yyyy-MM-dd"),
                })}
              >
                Plan tomorrow
              </Link>
            </section>
            <section className="surface folio-card calendar-goals grid gap-2">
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
                      className="w-full h-2"
                      aria-label={label}
                      value={Math.min(minutes, target)}
                      max={target}
                    />
                  </div>
                );
              })}
            </section>
          </div>
        </div>
        {plan && (
          <section className="surface folio-card calendar-revisions">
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
            <div className="revision-dates">
              {revisionStrip.map((day) => {
                const subject = revisionSubject(plan, day.date);
                const exam = day.date === plan.examDate;
                if (!subject && !exam) return null;
                return (
                  <Link
                    key={day.date}
                    aria-haspopup="dialog"
                    scroll={false}
                    className="rounded-xl bg-[var(--accent-soft)] p-3 grid gap-1 content-start"
                    href={calendarHref(selectedMonthStart, selectedWeekStart, {
                      day: day.date,
                    })}
                  >
                    <small>
                      {format(new Date(day.date + "T00:00:00"), "EEE") + ", " + formatDay(day.date)}
                    </small>
                    <strong>{exam ? "Exam day" : subject}</strong>
                    <small>{day.focusMinutes} min logged</small>
                  </Link>
                );
              })}
              {!revisionStrip.some(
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
      </div>
      {selectedDayParam && (
        <DayDialog
          day={selectedDayKey}
          closeHref={closeSelectedDayHref}
          title={
            (isToday ? "Today · " : "") +
            format(new Date(selectedDayKey + "T00:00:00"), "EEEE") + ", " + formatDay(selectedDayKey)
          }
        >
          {isPast && progress}
          {plan && !isPast && (
            <p className="rounded-lg bg-[var(--accent-soft)] p-3 text-sm">
              {plan.examDate === selectedDayKey
                ? "Exam day"
                : revision ? "Revision: " + revision : "No revision scheduled"}
            </p>
          )}
          {planner}
          {isToday && progress}
        </DayDialog>
      )}
    </AppShell>
  );
}
