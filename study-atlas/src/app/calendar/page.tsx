import { DayPlanner } from "@/components/day-planner";
import { plannerDays, subjectTimeRows } from "@/lib/planner";
import { revisionSubject, examLabel, daysBetween } from "@/lib/study-plan";
import { studyDate } from "@/lib/study-date";
import type { Metadata } from "next";
import {
  addDays,
  endOfMonth,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";
import type {
  AppOverviewData,

} from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendar",
  description: "Explore study hours, weekly focus and review history.",
  robots: {
    index: false,
    follow: false,
  },
};

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

function compact(value: number) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function axisLinePath(
  values: number[],
  max: number,
  width: number,
  height: number,
  padX: number,
  padY: number,
) {
  if (values.length === 0) return "";
  const plotWidth = width - padX * 2;
  const plotHeight = height - padY * 2;
  const step = values.length > 1 ? plotWidth / (values.length - 1) : plotWidth;

  return values
    .map((value, index) => {
      const x = Math.round(padX + index * step);
      const y = Math.round(
        padY + plotHeight - (value / Math.max(1, max)) * plotHeight,
      );
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}

type ComboChartDatum = {
  label: string;
  primaryMinutes: number;
  secondary: number;
  secondaryLabel: string;
};

function formatHoursFromMinutes(minutes: number) {
  const hours = minutes / 60;
  if (hours === 0) return "0h";
  if (hours < 1) return `${minutes}m`;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

const chartPrimary = "var(--chart-primary, #18c97b)";

function comboChartPath(
  points: ComboChartDatum[],
  max: number,
  width: number,
  height: number,
  padX: number,
  padY: number,
  getValue: (point: ComboChartDatum) => number,
) {
  if (points.length === 0) return "";
  const plotWidth = width - padX * 2;
  const plotHeight = height - padY * 2;
  const step = points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;

  return points
    .map((point, index) => {
      const x = Math.round(padX + index * step);
      const y = Math.round(
        padY + plotHeight - (getValue(point) / Math.max(1, max)) * plotHeight,
      );
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}

function ActivityComboChart({
  data,
  secondaryName,
  ariaLabel,
  variant = "bars",
  showSecondarySeries = true,
}: {
  data: ComboChartDatum[];
  secondaryName: string;
  ariaLabel: string;
  variant?: "bars" | "lines";
  showSecondarySeries?: boolean;
}) {
  const chart = { width: 620, height: 260, padX: 58, padY: 34 };
  const maxMinutes = Math.max(60, ...data.map((point) => point.primaryMinutes));
  const maxHours = Math.ceil(maxMinutes / 60);
  const primaryAxisMaxMinutes = maxHours * 60;
  const maxSecondary = Math.max(4, ...data.map((point) => point.secondary));
  const plotWidth = chart.width - chart.padX * 2;
  const plotHeight = chart.height - chart.padY * 2;
  const slot = data.length > 0 ? plotWidth / data.length : plotWidth;
  const barWidth = Math.max(22, Math.min(46, slot * 0.55));
  const primaryPath = comboChartPath(
    data,
    primaryAxisMaxMinutes,
    chart.width,
    chart.height,
    chart.padX,
    chart.padY,
    (point) => point.primaryMinutes,
  );
  const secondaryPath = comboChartPath(
    data,
    maxSecondary,
    chart.width,
    chart.height,
    chart.padX,
    chart.padY,
    (point) => point.secondary,
  );
  const tickValues = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-4 text-xs font-bold text-[color:var(--muted)]">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-[color:var(--chart-primary,#18c97b)]" />{" "}
          Focus hours
        </span>
        {showSecondarySeries ? (
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-black dark:bg-white" />{" "}
            {secondaryName}
          </span>
        ) : null}
      </div>
      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className="h-56 w-full sm:h-64 lg:h-72"
        role="img"
        aria-label={ariaLabel}
      >
        {tickValues.map((ratio) => {
          const y = chart.padY + (1 - ratio) * plotHeight;
          const hourLabel = Math.round(maxHours * ratio);
          const secondaryLabel = Math.round(maxSecondary * ratio);
          return (
            <g key={ratio}>
              <line
                x1={chart.padX}
                x2={chart.width - chart.padX}
                y1={y}
                y2={y}
                stroke="currentColor"
                opacity={ratio === 0 ? "0.45" : "0.12"}
                strokeDasharray={ratio === 0 ? undefined : "8 10"}
              />
              <text
                x={chart.padX - 12}
                y={y + 4}
                textAnchor="end"
                className="fill-[color:var(--muted)] text-[10px] font-bold"
              >
                {hourLabel}h
              </text>
              {showSecondarySeries ? (
                <text
                  x={chart.width - chart.padX + 12}
                  y={y + 4}
                  textAnchor="start"
                  className="fill-[color:var(--muted)] text-[10px] font-bold"
                >
                  {secondaryLabel}
                </text>
              ) : null}
            </g>
          );
        })}
        <line
          x1={chart.padX}
          x2={chart.padX}
          y1={chart.padY}
          y2={chart.height - chart.padY}
          stroke="currentColor"
          opacity="0.34"
        />
        {showSecondarySeries ? (
          <line
            x1={chart.width - chart.padX}
            x2={chart.width - chart.padX}
            y1={chart.padY}
            y2={chart.height - chart.padY}
            stroke="currentColor"
            opacity="0.18"
          />
        ) : null}
        {variant === "bars"
          ? data.map((point, index) => {
              const x = chart.padX + slot * index + slot / 2;
              const barHeightPx = Math.max(
                6,
                (point.primaryMinutes / primaryAxisMaxMinutes) * plotHeight,
              );
              const y = chart.padY + plotHeight - barHeightPx;
              return (
                <g key={point.label}>
                  <rect
                    x={x - barWidth / 2}
                    y={y}
                    width={barWidth}
                    height={barHeightPx}
                    rx="13"
                    fill={chartPrimary}
                  >
                    <title>{`${point.label}: ${formatHoursFromMinutes(point.primaryMinutes)} focus, ${point.secondaryLabel}`}</title>
                  </rect>
                  <text
                    x={x}
                    y={y + Math.min(26, Math.max(15, barHeightPx / 2))}
                    textAnchor="middle"
                    className="fill-black text-[10px] font-bold"
                  >
                    {formatHoursFromMinutes(point.primaryMinutes)}
                  </text>
                  <text
                    x={x}
                    y={chart.height - 10}
                    textAnchor="middle"
                    className="fill-[color:var(--muted)] text-[10px] font-bold"
                  >
                    {point.label}
                  </text>
                </g>
              );
            })
          : null}
        {variant === "lines" ? (
          <path
            d={primaryPath}
            fill="none"
            stroke={chartPrimary}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="5"
          />
        ) : null}
        {variant === "lines"
          ? data.map((point, index) => {
              const x =
                data.length > 1
                  ? chart.padX + (plotWidth / (data.length - 1)) * index
                  : chart.padX + plotWidth / 2;
              const y =
                chart.padY +
                plotHeight -
                (point.primaryMinutes / primaryAxisMaxMinutes) * plotHeight;
              return (
                <g key={`${point.label}-primary`}>
                  <circle
                    cx={x}
                    cy={y}
                    r="4.8"
                    fill={chartPrimary}
                    stroke="white"
                    strokeWidth="2"
                  >
                    <title>{`${point.label}: ${formatHoursFromMinutes(point.primaryMinutes)} focus, ${point.secondaryLabel}`}</title>
                  </circle>
                  <text
                    x={x}
                    y={chart.height - 10}
                    textAnchor="middle"
                    className="fill-[color:var(--muted)] text-[10px] font-bold"
                  >
                    {point.label}
                  </text>
                </g>
              );
            })
          : null}
        {showSecondarySeries ? (
          <path
            d={secondaryPath}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
            opacity="0.72"
          />
        ) : null}
        {showSecondarySeries
          ? data.map((point, index) => {
              const x =
                data.length > 1
                  ? chart.padX + (plotWidth / (data.length - 1)) * index
                  : chart.padX + plotWidth / 2;
              const y =
                chart.padY +
                plotHeight -
                (point.secondary / maxSecondary) * plotHeight;
              return (
                <circle
                  key={`${point.label}-secondary`}
                  cx={x}
                  cy={y}
                  r="4.5"
                  fill="currentColor"
                  stroke="white"
                  strokeWidth="2"
                >
                  <title>{`${point.label}: ${point.secondaryLabel}`}</title>
                </circle>
              );
            })
          : null}
        <text
          x={chart.padX}
          y="16"
          className="fill-[color:var(--muted)] text-[10px] font-bold uppercase tracking-[0.18em]"
        >
          Focus hours
        </text>
        {showSecondarySeries ? (
          <text
            x={chart.width - chart.padX}
            y="16"
            textAnchor="end"
            className="fill-[color:var(--muted)] text-[10px] font-bold uppercase tracking-[0.18em]"
          >
            {secondaryName}
          </text>
        ) : null}
      </svg>
    </div>
  );
}

function Panel({
  title,
  eyebrow,
  action,
  children,
  className = "",
}: {
  title: string;
  eyebrow?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`relative rounded-[1.65rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="mt-1 text-2xl font-black tracking-[-0.06em]">
            {title}
          </h2>
        </div>
        {action ? <div className="shrink-0 sm:ml-auto">{action}</div> : null}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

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

function getRecentActivity(data: AppOverviewData, daysBack: number) {
  const pomodoroByDate = new Map(
    data.calendar.pomodoro.days.map((day) => [day.date, day]),
  );
  const reviewByDate = new Map(
    data.calendar.days.map((day) => [day.date, day]),
  );
  const taskByDate = new Map(
    data.calendar.studyDays.map((day) => [day.date, day]),
  );
  const today = studyDate();

  return Array.from({ length: daysBack }, (_, index) => {
    const date = format(subDays(today, daysBack - index - 1), "yyyy-MM-dd");
    const tasks = taskByDate.get(date)?.tasks ?? [];
    return {
      date,
      reviews: reviewByDate.get(date)?.reviews ?? 0,
      rating: reviewByDate.get(date)?.averageRating ?? 0,
      focusMinutes: pomodoroByDate.get(date)?.minutes ?? 0,
      sessions: pomodoroByDate.get(date)?.sessions ?? 0,
      tasksDone: tasks.filter((task) => task.completed).length,
    };
  });
}

function emptyActivityDay(date: string) {
  return {
    date,
    reviews: 0,
    rating: 0,
    focusMinutes: 0,
    sessions: 0,
    tasksDone: 0,
  };
}

function parseMonthParam(value?: string) {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return startOfMonth(studyDate());
  const date = new Date(`${value}-01T00:00:00`);
  return Number.isNaN(date.getTime())
    ? startOfMonth(studyDate())
    : startOfMonth(date);
}

function parseWeekParam(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return startOfWeek(studyDate(), { weekStartsOn: 1 });
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? startOfWeek(studyDate(), { weekStartsOn: 1 })
    : startOfWeek(date, { weekStartsOn: 1 });
}

type PeriodMode = "week" | "month";

function analysisHrefWithState(
  monthStart: Date,
  weekStart: Date,
  options: {
    hours?: PeriodMode;
    pomodoro?: PeriodMode;
    subject?: PeriodMode;
    day?: string | null;
  } = {},
) {
  const params = new URLSearchParams({
    month: format(monthStart, "yyyy-MM"),
    week: format(weekStart, "yyyy-MM-dd"),
  });

  if (options.hours) params.set("hours", options.hours);
  if (options.pomodoro) params.set("pomodoro", options.pomodoro);
  if (options.subject) params.set("subject", options.subject);
  if (options.day) params.set("day", options.day);

  return `/calendar?${params.toString()}`;
}

function nextMonthStart(monthStart: Date) {
  return startOfMonth(addDays(endOfMonth(monthStart), 1));
}

function parsePeriodMode(value?: string): PeriodMode {
  return value === "month" ? "month" : "week";
}

const glass = [
  "inline-flex items-center gap-1 rounded-full p-1",
  "bg-black/[0.06] border border-black/[0.1]",
  "shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_3px_rgba(0,0,0,0.07)]",
].join(" ");

const glassActive = [
  "bg-white text-[#1c1c1e]",
  "shadow-[0_1px_4px_rgba(0,0,0,0.12),0_0.5px_1px_rgba(0,0,0,0.08),inset_0_0.5px_0_white]",
].join(" ");

const glassIdle =
  "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-black/[0.06]";
const glassArrow =
  "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-black/[0.06]";

const pill =
  "grid place-items-center h-[30px] rounded-full px-4 text-xs font-semibold tracking-wide transition-all duration-150";

function PeriodModePill({
  active,
}: {
  active: "Day" | "Week" | "Month" | "Year";
  tone?: "light" | "dark";
}) {
  return (
    <div className={glass}>
      <span className={`${pill} ${glassActive}`}>{active}</span>
    </div>
  );
}

function PeriodModeSwitch({
  active,
  weekHref,
  monthHref,
}: {
  active: PeriodMode;
  weekHref: string;
  monthHref: string;
}) {
  return (
    <div className={glass}>
      {[
        { key: "week", label: "Week", href: weekHref },
        { key: "month", label: "Month", href: monthHref },
      ].map((item) => (
        <Link
          key={item.key}
          href={item.href}
          scroll={false}
          prefetch
          className={`${pill} min-w-[64px] ${active === item.key ? glassActive : glassIdle}`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

function PeriodPager({
  previousHref,
  currentHref,
  nextHref,
  currentLabel = "Current",
}: {
  previousHref: string;
  currentHref: string;
  nextHref: string;
  currentLabel?: string;
  tone?: "light" | "dark";
}) {
  return (
    <div className={glass}>
      <Link
        href={previousHref}
        scroll={false}
        prefetch
        aria-label="Previous period"
        className={`${pill} min-w-11 !px-0 ${glassArrow}`}
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2} />
      </Link>
      <Link
        href={currentHref}
        scroll={false}
        prefetch
        className={`${pill} min-w-[72px] ${glassActive}`}
      >
        {currentLabel}
      </Link>
      <Link
        href={nextHref}
        scroll={false}
        prefetch
        aria-label="Next period"
        className={`${pill} min-w-11 !px-0 ${glassArrow}`}
      >
        <ChevronRight className="h-4 w-4" strokeWidth={2} />
      </Link>
    </div>
  );
}

function GraphStats({
  items,
}: {
  items: Array<{ label: string; value: string }>;
}) {
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-[1rem] bg-black/5 p-3 text-center dark:bg-white/10"
        >
          <p className="text-xs font-bold text-[color:var(--muted)]">
            {item.label}
          </p>
          <p className="mt-1 text-sm font-black">{item.value}</p>
        </div>
      ))}
    </div>
  );
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams?: Promise<{
    month?: string;
    week?: string;
    hours?: string;
    pomodoro?: string;
    subject?: string;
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
  const courseTrack = data.courseTrack;
  const settings = data.settings;
  const today = studyDate();
  const selectedMonthStart = parseMonthParam(params?.month);
  const selectedWeekStart = parseWeekParam(params?.week);
  const studyHoursMode = parsePeriodMode(params?.hours);
  const pomodoroMode = parsePeriodMode(params?.pomodoro);
  const subjectMode = parsePeriodMode(params?.subject);
  const selectedDayParam =
    params?.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day) &&
    Number.isFinite(Date.parse(params.day)) && new Date(params.day).toISOString().startsWith(params.day)
      ? params.day : null;
  const selectedDayKey = selectedDayParam ?? format(today, "yyyy-MM-dd");
  const selectedWeekEnd = addDays(selectedWeekStart, 6);
  const activityDays = getRecentActivity(data, 370);
  const activityByDate = new Map(activityDays.map((day) => [day.date, day]));
  const getActivityDay = (date: Date) => {
    const key = format(date, "yyyy-MM-dd");
    return activityByDate.get(key) ?? emptyActivityDay(key);
  };
  const monthLength = Number(format(endOfMonth(selectedMonthStart), "d"));
  const monthDays = Array.from({ length: monthLength }, (_, index) => {
    return getActivityDay(addDays(selectedMonthStart, index));
  });
  const selectedDay =
    activityByDate.get(selectedDayKey) ?? emptyActivityDay(selectedDayKey);
  const selectedStudyDay = calendar.studyDays.find(
    (day) => day.date === selectedDayKey,
  );
  const todayKey = format(today, "yyyy-MM-dd");
  const planner = daysBetween(todayKey,selectedDayKey) >= -370 && daysBetween(todayKey,selectedDayKey) <= 365
    ? <DayPlanner key={user.id+selectedDayKey} owner={user.id} today={todayKey} date={selectedDayKey}
        days={plannerDays(calendar.studyDays,selectedDayKey,todayKey)} />
    : <p>Choose a date within one year of today to edit tasks.</p>;
  const selectedDayAchievement =
    selectedStudyDay?.studied?.trim() || "No study log yet";
  const selectedDayTasks = selectedStudyDay?.tasks ?? [];
  const selectedDaySessions = calendar.pomodoro.sessions.filter(
    (session) =>
      format(studyDate(new Date(session.completedAt)), "yyyy-MM-dd") ===
      selectedDayKey,
  );
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    return getActivityDay(addDays(selectedWeekStart, index));
  });
  const selectedWeekDates = new Set(weekDays.map((day) => day.date));
  const selectedWeekSessions = calendar.pomodoro.sessions.filter((session) => {
    return selectedWeekDates.has(
      format(studyDate(new Date(session.completedAt)), "yyyy-MM-dd"),
    );
  });
  const monthDates = new Set(monthDays.map((day) => day.date));
  const selectedMonthSessions = calendar.pomodoro.sessions.filter((session) => {
    return monthDates.has(
      format(studyDate(new Date(session.completedAt)), "yyyy-MM-dd"),
    );
  });
  const weeklyBuckets = Array.from({ length: 6 }, (_, index) => {
    const start = addDays(selectedWeekStart, -(5 - index) * 7);
    const dates = Array.from({ length: 7 }, (_, dayIndex) =>
      format(addDays(start, dayIndex), "yyyy-MM-dd"),
    );
    const rows = dates.map(
      (date) => activityByDate.get(date) ?? emptyActivityDay(date),
    );
    return {
      label: format(start, "d MMM"),
      focus: rows.reduce((sum, day) => sum + day.focusMinutes, 0),
      sessions: rows.reduce((sum, day) => sum + day.sessions, 0),
      reviews: rows.reduce((sum, day) => sum + day.reviews, 0),
    };
  });
  const monthWeekStarts: Date[] = [];
  const monthLastDate =
    format(selectedMonthStart, "yyyy-MM") === format(today, "yyyy-MM")
      ? today
      : endOfMonth(selectedMonthStart);
  for (
    let cursor = startOfWeek(selectedMonthStart, { weekStartsOn: 1 });
    cursor <= monthLastDate;
    cursor = addDays(cursor, 7)
  ) {
    monthWeekStarts.push(cursor);
  }
  const monthlyWeekBuckets = monthWeekStarts.map((start) => {
    const dates = Array.from({ length: 7 }, (_, dayIndex) =>
      format(addDays(start, dayIndex), "yyyy-MM-dd"),
    );
    const rows = dates.map(
      (date) => activityByDate.get(date) ?? emptyActivityDay(date),
    );
    return {
      label: format(start, "d MMM"),
      focus: rows.reduce((sum, day) => sum + day.focusMinutes, 0),
      sessions: rows.reduce((sum, day) => sum + day.sessions, 0),
      reviews: rows.reduce((sum, day) => sum + day.reviews, 0),
    };
  });
  const trendDays = Array.from({ length: 28 }, (_, index) =>
    getActivityDay(subDays(selectedWeekEnd, 27 - index)),
  );
  const selectedWeekFocus = weekDays.reduce(
    (sum, day) => sum + day.focusMinutes,
    0,
  );
  const selectedWeekReviews = weekDays.reduce(
    (sum, day) => sum + day.reviews,
    0,
  );
  const trendFocus = trendDays.reduce((sum, day) => sum + day.focusMinutes, 0);
  const trendReviews = trendDays.reduce((sum, day) => sum + day.reviews, 0);
  const selectedMonthFocus = monthDays.reduce(
    (sum, day) => sum + day.focusMinutes,
    0,
  );
  const plan = settings.studyPlan;
  const countdown = plan && daysBetween(todayKey,plan.examDate);
  const goals = [
    {label:"Today", minutes:activityByDate.get(todayKey)?.focusMinutes ?? 0, days:1},
    {label:"Week of "+format(selectedWeekStart,"d MMM"), minutes:selectedWeekFocus, days:7, hours:settings.weeklyFocusHours},
    {label:format(selectedMonthStart,"MMMM yyyy"), minutes:selectedMonthFocus, days:monthLength, hours:settings.monthlyFocusHours},
  ];
  const subjectTime = subjectTimeRows(
    [...new Set([...(plan?.subjects ?? []), ...courseTrack.subjects.map(s => s.name)])],
    subjectMode === "month" ? selectedMonthSessions : selectedWeekSessions,
  );
  const maxSubjectMinutes = Math.max(
    1,
    ...subjectTime.map((row) => row.minutes),
  );
  const trendChart = {
    width: 620,
    height: 240,
    padX: 58,
    padY: 34,
    maxFocus: Math.max(60, ...trendDays.map((day) => day.focusMinutes)),
    maxReviews: Math.max(5, ...trendDays.map((day) => day.reviews)),
  };
  const trendFocusPath = axisLinePath(
    trendDays.map((day) => day.focusMinutes),
    trendChart.maxFocus,
    trendChart.width,
    trendChart.height,
    trendChart.padX,
    trendChart.padY,
  );
  const trendReviewPath = axisLinePath(
    trendDays.map((day) => day.reviews),
    trendChart.maxReviews,
    trendChart.width,
    trendChart.height,
    trendChart.padX,
    trendChart.padY,
  );
  const trendTickIndexes = [0, 6, 13, 20, trendDays.length - 1];
  const monthlyStudyHours = monthlyWeekBuckets.reduce(
    (sum, week) => sum + week.focus,
    0,
  );
  const monthlyPomodoroSessions = monthlyWeekBuckets.reduce(
    (sum, week) => sum + week.sessions,
    0,
  );
  const maxMonthlyPomodoroSessions = Math.max(
    1,
    ...monthlyWeekBuckets.map((week) => week.sessions),
  );
  const maxMonthlyComparison = Math.max(
    1,
    ...monthlyWeekBuckets.map((week) => week.focus),
  );
  const monthlyFirstWeek = monthlyWeekBuckets[0]?.focus ?? 0;
  const monthlyLastWeek =
    monthlyWeekBuckets[monthlyWeekBuckets.length - 1]?.focus ?? 0;
  const monthlyTrend =
    monthlyFirstWeek === 0
      ? monthlyLastWeek > 0
        ? 100
        : 0
      : Math.round(
          ((monthlyLastWeek - monthlyFirstWeek) / monthlyFirstWeek) * 100,
        );
  const pomodoroWeeklyChartData = weekDays.map((day) => ({
    label: format(new Date(`${day.date}T00:00:00`), "EEE"),
    primaryMinutes: day.focusMinutes,
    secondary: day.sessions,
    secondaryLabel: `${day.sessions} sessions`,
  }));
  const pomodoroMonthlyChartData = monthlyWeekBuckets.map((week) => ({
    label: week.label,
    primaryMinutes: week.focus,
    secondary: week.sessions,
    secondaryLabel: `${week.sessions} sessions`,
  }));
  const studyWeeklyChartData = weeklyBuckets.map((week) => ({
    label: week.label,
    primaryMinutes: week.focus,
    secondary: week.reviews,
    secondaryLabel: `${week.reviews} reviews`,
  }));
  const studyMonthlyChartData = monthlyWeekBuckets.map((week) => ({
    label: week.label,
    primaryMinutes: week.focus,
    secondary: week.reviews,
    secondaryLabel: `${week.reviews} reviews`,
  }));
  const currentMonthStart = startOfMonth(today);
  const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
  const monthPager = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <PeriodModePill active="Month" />
      <PeriodPager
        previousHref={analysisHrefWithState(
          subMonths(selectedMonthStart, 1),
          selectedWeekStart,
          {
            hours: studyHoursMode,
            pomodoro: pomodoroMode,
            subject: subjectMode,
            day: null,
          },
        )}
        currentHref={analysisHrefWithState(
          currentMonthStart,
          selectedWeekStart,
          {
            hours: studyHoursMode,
            pomodoro: pomodoroMode,
            subject: subjectMode,
            day: null,
          },
        )}
        nextHref={analysisHrefWithState(
          nextMonthStart(selectedMonthStart),
          selectedWeekStart,
          {
            hours: studyHoursMode,
            pomodoro: pomodoroMode,
            subject: subjectMode,
            day: null,
          },
        )}
        currentLabel="Current"
      />
    </div>
  );
  const monthOnlyPager = (
    <PeriodPager
      previousHref={analysisHrefWithState(
        subMonths(selectedMonthStart, 1),
        selectedWeekStart,
        { hours: studyHoursMode, pomodoro: pomodoroMode, subject: subjectMode },
      )}
      currentHref={analysisHrefWithState(currentMonthStart, selectedWeekStart, {
        hours: studyHoursMode,
        pomodoro: pomodoroMode,
        subject: subjectMode,
      })}
      nextHref={analysisHrefWithState(
        nextMonthStart(selectedMonthStart),
        selectedWeekStart,
        { hours: studyHoursMode, pomodoro: pomodoroMode, subject: subjectMode },
      )}
      currentLabel="Current"
    />
  );
  const weekPager = (
    tone: "light" | "dark" = "light",
    options: { showMode?: boolean } = {},
  ) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {options.showMode === false ? null : (
        <PeriodModePill active="Week" tone={tone} />
      )}
      <PeriodPager
        previousHref={analysisHrefWithState(
          selectedMonthStart,
          addDays(selectedWeekStart, -7),
          {
            hours: studyHoursMode,
            pomodoro: pomodoroMode,
            subject: subjectMode,
          },
        )}
        currentHref={analysisHrefWithState(
          selectedMonthStart,
          currentWeekStart,
          {
            hours: studyHoursMode,
            pomodoro: pomodoroMode,
            subject: subjectMode,
          },
        )}
        nextHref={analysisHrefWithState(
          selectedMonthStart,
          addDays(selectedWeekStart, 7),
          {
            hours: studyHoursMode,
            pomodoro: pomodoroMode,
            subject: subjectMode,
          },
        )}
        tone={tone}
      />
    </div>
  );
  const studyHoursAction = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <PeriodModeSwitch
        active={studyHoursMode}
        weekHref={analysisHrefWithState(selectedMonthStart, selectedWeekStart, {
          hours: "week",
          pomodoro: pomodoroMode,
          subject: subjectMode,
        })}
        monthHref={analysisHrefWithState(
          selectedMonthStart,
          selectedWeekStart,
          { hours: "month", pomodoro: pomodoroMode, subject: subjectMode },
        )}
      />
      {studyHoursMode === "month"
        ? monthOnlyPager
        : weekPager("light", { showMode: false })}
    </div>
  );
  const pomodoroAction = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <PeriodModeSwitch
        active={pomodoroMode}
        weekHref={analysisHrefWithState(selectedMonthStart, selectedWeekStart, {
          hours: studyHoursMode,
          pomodoro: "week",
          subject: subjectMode,
        })}
        monthHref={analysisHrefWithState(
          selectedMonthStart,
          selectedWeekStart,
          { hours: studyHoursMode, pomodoro: "month", subject: subjectMode },
        )}
      />
      {pomodoroMode === "month"
        ? monthOnlyPager
        : weekPager("light", { showMode: false })}
    </div>
  );
  const subjectAction = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <PeriodModeSwitch
        active={subjectMode}
        weekHref={analysisHrefWithState(selectedMonthStart, selectedWeekStart, {
          hours: studyHoursMode,
          pomodoro: pomodoroMode,
          subject: "week",
        })}
        monthHref={analysisHrefWithState(
          selectedMonthStart,
          selectedWeekStart,
          { hours: studyHoursMode, pomodoro: pomodoroMode, subject: "month" },
        )}
      />
      {subjectMode === "month"
        ? monthOnlyPager
        : weekPager("light", { showMode: false })}
    </div>
  );
  const closeSelectedDayHref = analysisHrefWithState(
    selectedMonthStart,
    selectedWeekStart,
    {
      hours: studyHoursMode,
      pomodoro: pomodoroMode,
      subject: subjectMode,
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
          <h1 className="headline">Study calendar</h1>
          {plan && countdown !== undefined ? <strong>
            {countdown < 0 ? "Exam passed" : countdown === 0 ? "Exam today" : countdown === 1 ? "Exam tomorrow" : countdown+" days to exam"}
            {" · "}{format(new Date(plan.examDate+"T00:00:00"),"d MMM yyyy")}
          </strong> : <Link className="tool" href="/onboarding">Set exam date</Link>}
        </div>
        <div className="grid gap-4 items-start lg:grid-cols-2">
          <section className="surface min-w-0">
            {!selectedDayParam ? planner : <h2>Daily plan</h2>}
            <Link className="tool mt-3" href={analysisHrefWithState(selectedMonthStart,selectedWeekStart,{day:format(addDays(today,1),"yyyy-MM-dd")})}>Plan tomorrow</Link>
          </section>
          <section className="surface grid gap-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h2>Focus targets</h2>
              <Link className="tool" href="/settings">Edit targets</Link>
            </div>
            {goals.map(({label,minutes,days,hours})=>{
              const target=hours ? hours*60 : settings.dailyFocusMinutes*days;
              return <div key={label} className="grid gap-1">
                <div className="flex flex-wrap justify-between gap-1">
                  <strong>{label}</strong>
                  <span>{formatHoursFromMinutes(minutes)} of {formatHoursFromMinutes(target)}</span>
                </div>
                <progress className="w-full h-2 accent-[var(--accent)]" aria-label={label} value={Math.min(minutes,target)} max={target}/>
                <small>{minutes>=target?"Goal reached":formatHoursFromMinutes(target-minutes)+" left"}</small>
              </div>;
            })}
            <small>Completed Focus sessions count towards these goals. Weekly and monthly targets use your daily goal unless set separately.</small>
          </section>
        </div>
        {plan && (
          <section className="surface">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2>Revision schedule</h2>
                <small>{examLabel(plan)} · {settings.dailyFocusMinutes} min daily goal</small>
              </div>
              <Link className="tool" href="/onboarding">Edit study plan</Link>
            </div>
            <div className="grid gap-2 mt-3 sm:grid-cols-2 lg:grid-cols-4">
              {weekDays.map(day => {
                const subject = revisionSubject(plan, day.date);
                const exam = day.date === plan.examDate;
                if (!subject && !exam) return null;
                return <Link key={day.date} className="rounded-xl bg-[var(--accent-soft)] p-3 grid gap-1 content-start"
                  href={analysisHrefWithState(selectedMonthStart, selectedWeekStart, {day:day.date})}>
                  <small>{format(new Date(day.date+"T00:00:00"),"EEE, d MMM")}</small>
                  <strong>{exam ? "Exam day" : subject}</strong>
                  <small>{day.focusMinutes} min logged</small>
                </Link>;
              })}
              {!weekDays.some(day => revisionSubject(plan,day.date) || day.date===plan.examDate) &&
                <small className="col-span-full">No revision scheduled for this week.</small>}
            </div>
          </section>
        )}
        <section className="atlas-grid">
          {[
            [
              "Active days",
              String(
                weekDays.filter((d) => d.reviews || d.focusMinutes).length,
              ),
              "In selected week",
            ],
            [
              "Weekly focus",
              formatHoursFromMinutes(selectedWeekFocus),
              `${selectedWeekSessions.length} / ${settings.weeklyPomodoroTarget} focus sessions`,
            ],
            [
              "Reviews",
              compact(selectedWeekReviews),
              `${settings.weeklyReviewTarget} weekly target`,
            ],
            [
              "Current streak",
              String(calendar.currentStreak),
              "Consecutive days",
            ],
          ].map(([label, value, detail]) => (
            <article key={label} className="surface">
              <h2>{label}</h2>
              <strong className="metric">{value}</strong>
              <small>{detail}</small>
            </article>
          ))}
        </section>

        <section className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <Panel
            title="Monthly Study Heatmap"
            eyebrow={format(selectedMonthStart, "MMMM yyyy")}
            action={monthPager}
          >
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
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
                    href={analysisHrefWithState(
                      selectedMonthStart,
                      selectedWeekStart,
                      {
                        hours: studyHoursMode,
                        pomodoro: pomodoroMode,
                        subject: subjectMode,
                        day: day.date,
                      },
                    )}
                    scroll={false}
                    prefetch={false}
                    className={`group grid min-w-0 aspect-square place-items-center rounded-2xl text-xs font-black transition duration-100 hover:-translate-y-0.5 hover:border-black/20 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_16px_36px_rgba(31,50,48,0.13)] ${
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
            <GraphStats
              items={[
                {
                  label: "Focus",
                  value: `${Math.round(monthDays.reduce((sum, day) => sum + day.focusMinutes, 0) / 60)}h`,
                },
                {
                  label: "Reviews",
                  value: compact(
                    monthDays.reduce((sum, day) => sum + day.reviews, 0),
                  ),
                },
                {
                  label: "Active days",
                  value: String(
                    monthDays.filter(
                      (day) =>
                        day.focusMinutes > 0 ||
                        day.reviews > 0 ||
                        day.tasksDone > 0,
                    ).length,
                  ),
                },
              ]}
            />
          </Panel>

          <Panel
            title="Focus + Review Analysis"
            eyebrow={`28 days ending ${format(selectedWeekEnd, "d MMM")}`}
            action={weekPager()}
          >
            <svg
              viewBox={`0 0 ${trendChart.width} ${trendChart.height}`}
              className="h-56 w-full sm:h-64"
              role="img"
              aria-label="28 day focus minutes and review count trend"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y =
                  trendChart.padY +
                  (1 - ratio) * (trendChart.height - trendChart.padY * 2);
                const focusLabel = Math.round(trendChart.maxFocus * ratio);
                const reviewLabel = Math.round(trendChart.maxReviews * ratio);
                return (
                  <g key={ratio}>
                    <line
                      x1={trendChart.padX}
                      x2={trendChart.width - trendChart.padX}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      opacity={ratio === 0 ? "0.45" : "0.12"}
                      strokeDasharray={ratio === 0 ? undefined : "8 10"}
                    />
                    <text
                      x={trendChart.padX - 12}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[color:var(--muted)] text-[10px] font-bold"
                    >
                      {focusLabel}m
                    </text>
                    <text
                      x={trendChart.width - trendChart.padX + 12}
                      y={y + 4}
                      textAnchor="start"
                      className="fill-[color:var(--muted)] text-[10px] font-bold"
                    >
                      {reviewLabel}
                    </text>
                  </g>
                );
              })}
              <line
                x1={trendChart.padX}
                x2={trendChart.padX}
                y1={trendChart.padY}
                y2={trendChart.height - trendChart.padY}
                stroke="currentColor"
                opacity="0.36"
              />
              <line
                x1={trendChart.width - trendChart.padX}
                x2={trendChart.width - trendChart.padX}
                y1={trendChart.padY}
                y2={trendChart.height - trendChart.padY}
                stroke="currentColor"
                opacity="0.18"
              />
              <path
                d={trendFocusPath}
                fill="none"
                stroke={chartPrimary}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="5"
              />
              <path
                d={trendReviewPath}
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
                opacity="0.78"
              />
              {trendDays.map((day, index) => {
                const plotWidth = trendChart.width - trendChart.padX * 2;
                const plotHeight = trendChart.height - trendChart.padY * 2;
                const x =
                  trendChart.padX +
                  (trendDays.length > 1
                    ? (plotWidth / (trendDays.length - 1)) * index
                    : 0);
                const y =
                  trendChart.padY +
                  plotHeight -
                  (day.focusMinutes / trendChart.maxFocus) * plotHeight;
                return day.focusMinutes > 0 ? (
                  <circle
                    key={day.date}
                    cx={x}
                    cy={y}
                    r="3.8"
                    fill={chartPrimary}
                    stroke="white"
                    strokeWidth="2"
                  >
                    <title>{`${format(new Date(`${day.date}T00:00:00`), "d MMM")}: ${day.focusMinutes}m focus, ${day.reviews} reviews`}</title>
                  </circle>
                ) : null;
              })}
              {trendTickIndexes.map((index) => {
                const day = trendDays[index];
                if (!day) return null;
                const plotWidth = trendChart.width - trendChart.padX * 2;
                const x =
                  trendChart.padX +
                  (trendDays.length > 1
                    ? (plotWidth / (trendDays.length - 1)) * index
                    : 0);
                return (
                  <g key={day.date}>
                    <line
                      x1={x}
                      x2={x}
                      y1={trendChart.height - trendChart.padY}
                      y2={trendChart.height - trendChart.padY + 6}
                      stroke="currentColor"
                      opacity="0.42"
                    />
                    <text
                      x={x}
                      y={trendChart.height - 10}
                      textAnchor="middle"
                      className="fill-[color:var(--muted)] text-[10px] font-bold"
                    >
                      {format(new Date(`${day.date}T00:00:00`), "d MMM")}
                    </text>
                  </g>
                );
              })}
              <text
                x={trendChart.padX}
                y="16"
                className="fill-[color:var(--muted)] text-[10px] font-bold uppercase tracking-[0.18em]"
              >
                Focus minutes
              </text>
              <text
                x={trendChart.width - trendChart.padX}
                y="16"
                textAnchor="end"
                className="fill-[color:var(--muted)] text-[10px] font-bold uppercase tracking-[0.18em]"
              >
                Reviews
              </text>
            </svg>
            <div className="mt-3 flex gap-4 text-xs font-bold text-[color:var(--muted)]">
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-[color:var(--chart-primary,#18c97b)]" />{" "}
                Focus minutes
              </span>
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-black dark:bg-white" />{" "}
                Reviews
              </span>
            </div>
            <GraphStats
              items={[
                {
                  label: "28d focus",
                  value: `${Math.round(trendFocus / 60)}h`,
                },
                { label: "28d reviews", value: compact(trendReviews) },
                {
                  label: "Daily avg",
                  value: `${Math.round(trendFocus / 28)}m`,
                },
              ]}
            />
          </Panel>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
          <Panel
            title={
              pomodoroMode === "month"
                ? "Monthly Pomodoro Analysis"
                : "Weekly Pomodoro Analysis"
            }
            eyebrow={
              pomodoroMode === "month"
                ? format(selectedMonthStart, "MMMM yyyy")
                : `${format(selectedWeekStart, "d MMM")} - ${format(selectedWeekEnd, "d MMM")}`
            }
            action={pomodoroAction}
          >
            {pomodoroMode === "month" ? (
              <div className="grid gap-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                      Focus
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                      {Math.round(selectedMonthFocus / 60)}h
                    </p>
                  </div>
                  <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                      Sessions
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                      {monthlyPomodoroSessions}
                    </p>
                  </div>
                  <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                      Best week
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                      {maxMonthlyPomodoroSessions}
                    </p>
                  </div>
                </div>
                <ActivityComboChart
                  data={pomodoroMonthlyChartData}
                  secondaryName="Sessions"
                  ariaLabel="Monthly Pomodoro week on week focus hours and sessions trend"
                  variant="lines"
                />
              </div>
            ) : (
              <div className="grid gap-5">
                <ActivityComboChart
                  data={pomodoroWeeklyChartData}
                  secondaryName="Sessions"
                  ariaLabel="Weekly Pomodoro focus hours and sessions"
                  showSecondarySeries={false}
                />
              </div>
            )}
          </Panel>

          <Panel
            title={
              studyHoursMode === "month"
                ? "Study Hours Monthly Trend"
                : "Study Hours Weekly Comparison"
            }
            eyebrow={
              studyHoursMode === "month"
                ? format(selectedMonthStart, "MMMM yyyy")
                : `6 weeks ending ${format(selectedWeekEnd, "d MMM")}`
            }
            action={studyHoursAction}
          >
            {studyHoursMode === "month" ? (
              <div className="grid gap-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                      Total focus
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                      {Math.round(monthlyStudyHours / 60)}h
                    </p>
                  </div>
                  <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                      Week trend
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                      {monthlyTrend >= 0 ? "+" : ""}
                      {monthlyTrend}%
                    </p>
                  </div>
                  <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                      Best week
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                      {Math.round(maxMonthlyComparison / 60)}h
                    </p>
                  </div>
                </div>
                <ActivityComboChart
                  data={studyMonthlyChartData}
                  secondaryName="Reviews"
                  ariaLabel="Monthly study hours week on week focus hours and reviews trend"
                  variant="lines"
                />
              </div>
            ) : (
              <div className="grid gap-5">
                <ActivityComboChart
                  data={studyWeeklyChartData}
                  secondaryName="Reviews"
                  ariaLabel="Weekly study hours comparison by focus hours and reviews"
                  showSecondarySeries={false}
                />
              </div>
            )}
          </Panel>
        </section>

        <section>
          <Panel
            title="Time by Subject"
            eyebrow={
              subjectMode === "month"
                ? format(selectedMonthStart, "MMMM yyyy")
                : `${format(selectedWeekStart, "d MMM")} - ${format(selectedWeekEnd, "d MMM")}`
            }
            action={subjectAction}
          >
            <div className="grid gap-3">
              {subjectTime.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm font-bold text-[color:var(--muted)]">
                  Add subject names in Pomodoro intentions to compare subject
                  time for this {subjectMode}.
                </p>
              ) : null}
              {subjectTime.map((row) => (
                <div key={row.name}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm font-black">
                    <span className="truncate">{row.name}</span>
                    <span>{row.minutes}m</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${percent(row.minutes, maxSubjectMinutes)}%`,
                        backgroundColor: chartPrimary,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <GraphStats
              items={[
                {
                  label: "Total",
                  value: `${Math.round((subjectMode === "month" ? selectedMonthFocus : selectedWeekFocus) / 60)}h`,
                },
                { label: "Subjects", value: String(subjectTime.filter(row=>row.name!=="Unassigned" && row.minutes>0).length) },
                { label: "Top subject", value: subjectTime.find(row=>row.name!=="Unassigned" && row.minutes>0)?.name ?? "None" },
              ]}
            />
          </Panel>
        </section>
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
                    `${selectedDayTasks.filter(task=>task.completed).length}/${selectedDayTasks.length}`,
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
