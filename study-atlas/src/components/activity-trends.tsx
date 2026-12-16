import { subjectTimeRows } from "@/lib/planner";
import { studyDate } from "@/lib/study-date";
import {
  addDays,
  endOfMonth,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { timed } from "@/lib/perf";
import type { AppOverviewData } from "@/lib/types";
function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

export function compact(value: number) {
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

export function formatHoursFromMinutes(minutes: number) {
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
  if (!data.some(point => point.primaryMinutes || (showSecondarySeries && point.secondary))) {
    return <p className="subtle">No activity recorded for this chart period.</p>;
  }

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
          const hourLabel = maxHours * ratio;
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
      <details className="text-sm">
        <summary className="cursor-pointer py-3">View chart values</summary>
        {data.map(point => <p key={point.label}>{point.label}: {point.primaryMinutes} min{showSecondarySeries && " · " + point.secondaryLabel}</p>)}
      </details>
    </div>
  );
}

export function Panel({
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

export function emptyActivityDay(date: string) {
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

export function analysisHrefWithState(
  monthStart: Date,
  weekStart: Date,
  options: {
    hours?: PeriodMode;
    pomodoro?: PeriodMode;
    subject?: PeriodMode;
  } = {},
) {
  const params = new URLSearchParams({
    month: format(monthStart, "yyyy-MM"),
    week: format(weekStart, "yyyy-MM-dd"),
  });

  if (options.hours) params.set("hours", options.hours);
  if (options.pomodoro) params.set("pomodoro", options.pomodoro);
  if (options.subject) params.set("subject", options.subject);

  return `/analysis?view=activity&${params.toString()}`;
}

export function nextMonthStart(monthStart: Date) {
  return startOfMonth(addDays(endOfMonth(monthStart), 1));
}

function parsePeriodMode(value?: string): PeriodMode {
  return value === "month" ? "month" : "week";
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
    <div className="view-switch" role="group" aria-label="Chart period">
      {[
        { key: "week", label: "Week", href: weekHref },
        { key: "month", label: "Month", href: monthHref },
      ].map((item) => (
        <Link
          key={item.key}
          href={item.href}
          scroll={false}
          prefetch
          aria-current={active === item.key ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

function PeriodPager({
  previousHref, currentHref, nextHref, period,
}: {
  previousHref: string;
  currentHref: string;
  nextHref: string;
  period: PeriodMode;
}) {
  return (
    <div className="view-switch" role="group" aria-label={`Change selected ${period}`}>
      <Link href={previousHref} scroll={false} aria-label={`Previous ${period}`}>
        <ChevronLeft size={16} />
      </Link>
      <Link href={currentHref} scroll={false}>This {period}</Link>
      <Link href={nextHref} scroll={false} aria-label={`Next ${period}`}>
        <ChevronRight size={16} />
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

export type ActivityParams = {
  month?: string;
  week?: string;
  hours?: string;
  pomodoro?: string;
  subject?: string;
};

export function studyPeriod(data: AppOverviewData, params: ActivityParams) {
  const today = studyDate();
  const selectedMonthStart = parseMonthParam(params?.month);
  const selectedWeekStart = parseWeekParam(params?.week);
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
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    return getActivityDay(addDays(selectedWeekStart, index));
  });
  const selectedWeekFocus = weekDays.reduce(
    (sum, day) => sum + day.focusMinutes,
    0,
  );
  const selectedMonthFocus = monthDays.reduce(
    (sum, day) => sum + day.focusMinutes,
    0,
  );

  return {
    today,
    selectedMonthStart,
    selectedWeekStart,
    activityByDate,
    getActivityDay,
    monthLength,
    monthDays,
    weekDays,
    selectedWeekFocus,
    selectedMonthFocus,
  };
}

export async function ActivityTrends({
  owner,
  params,
}: {
  owner: string;
  params: ActivityParams;
}) {
  const { getCachedAnalysisPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.analysis.totalData", () =>
    getCachedAnalysisPageDataForUser(owner),
  );
  const calendar = data.calendar;
  const courseTrack = data.courseTrack;
  const settings = data.settings;

  const {
    today,
    selectedMonthStart,
    selectedWeekStart,
    activityByDate,
    getActivityDay,
    monthDays,
    weekDays,
    selectedWeekFocus,
    selectedMonthFocus,
  } = studyPeriod(data, params);
  const studyHoursMode = parsePeriodMode(params?.hours);
  const pomodoroMode = parsePeriodMode(params?.pomodoro);
  const subjectMode = parsePeriodMode(params?.subject);
  const selectedWeekEnd = addDays(selectedWeekStart, 6);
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
    const rows = dates.filter(date => monthDates.has(date)).map(
      (date) => activityByDate.get(date) ?? emptyActivityDay(date),
    );
    return {
      label: format(start, "d MMM"),
      focus: rows.reduce((sum, day) => sum + day.focusMinutes, 0),
      sessions: rows.reduce((sum, day) => sum + day.sessions, 0),
      reviews: rows.reduce((sum, day) => sum + day.reviews, 0),
    };
  });
  const trendEnd = selectedWeekStart <= today && today < selectedWeekEnd ? today : selectedWeekEnd;
  const trendDays = Array.from({ length: 28 }, (_, index) =>
    getActivityDay(subDays(trendEnd, 27 - index)),
  );
  const selectedWeekReviews = weekDays.reduce(
    (sum, day) => sum + day.reviews,
    0,
  );
  const trendFocus = trendDays.reduce((sum, day) => sum + day.focusMinutes, 0);
  const trendReviews = trendDays.reduce((sum, day) => sum + day.reviews, 0);
  const plan = settings.studyPlan;
  const subjectTime = subjectTimeRows(
    [
      ...new Set([
        ...(plan?.subjects ?? []),
        ...courseTrack.subjects.map((s) => s.name),
      ]),
    ],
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
    0,
    ...monthlyWeekBuckets.map((week) => week.sessions),
  );
  const maxMonthlyComparison = Math.max(
    0,
    ...monthlyWeekBuckets.map((week) => week.focus),
  );
  const monthlyFirstWeek = monthlyWeekBuckets[0]?.focus ?? 0;
  const monthlyLastWeek =
    monthlyWeekBuckets[monthlyWeekBuckets.length - 1]?.focus ?? 0;
  const monthlyTrend = monthlyWeekBuckets.length > 1 && monthlyFirstWeek > 0
    ? Math.round(((monthlyLastWeek - monthlyFirstWeek) / monthlyFirstWeek) * 100)
    : null;
  const pomodoroWeeklyChartData = weekDays.map((day) => ({
    label: format(new Date(`${day.date}T00:00:00`), "EEE"),
    primaryMinutes: day.focusMinutes,
    secondary: day.sessions,
    secondaryLabel: `${day.sessions} ${day.sessions === 1 ? "session" : "sessions"}`,
  }));
  const pomodoroMonthlyChartData = monthlyWeekBuckets.map((week) => ({
    label: week.label,
    primaryMinutes: week.focus,
    secondary: week.sessions,
    secondaryLabel: `${week.sessions} ${week.sessions === 1 ? "session" : "sessions"}`,
  }));
  const studyWeeklyChartData = weeklyBuckets.map((week) => ({
    label: week.label,
    primaryMinutes: week.focus,
    secondary: week.reviews,
    secondaryLabel: `${week.reviews} ${week.reviews === 1 ? "review" : "reviews"}`,
  }));
  const studyMonthlyChartData = monthlyWeekBuckets.map((week) => ({
    label: week.label,
    primaryMinutes: week.focus,
    secondary: week.reviews,
    secondaryLabel: `${week.reviews} ${week.reviews === 1 ? "review" : "reviews"}`,
  }));
  const historyStart = subDays(today, 369);
  const weekUnavailable = selectedWeekStart > today || selectedWeekEnd < historyStart;
  const monthUnavailable = selectedMonthStart > today || endOfMonth(selectedMonthStart) < historyStart;
  const currentMonthStart = startOfMonth(today);
  const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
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
      period="month"
    />
  );
  const weekPager = (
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
        period="week"
      />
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
        : weekPager}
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
        : weekPager}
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
        : weekPager}
    </div>
  );

  return (
    <>
      <header className="page-heading">
        <h2 className="text-xl font-semibold">
          Week of {format(selectedWeekStart, "d MMM yyyy")}
        </h2>
        {weekPager}
      </header>
      <p className="subtle">
        Weekly charts share one week. Monthly charts share a separate month.{" "}
        History runs from {format(historyStart, "d MMM yyyy")} to {format(today, "d MMM yyyy")} (IST).
      </p>
      {!selectedWeekFocus && !selectedWeekReviews && (
        <p>{weekUnavailable
          ? "This week is outside the available history."
          : "No focus sessions or reviews recorded this week."}</p>
      )}
      {!weekUnavailable && <section className="summary-strip">
        {[
          [
            "Active days",
            String(weekDays.filter((d) => d.reviews || d.focusMinutes).length),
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
            "As of today",
          ],
        ].map(([label, value, detail]) => (
          <article key={label}>
            <h2>{label}</h2>
            <strong className="metric">{value}</strong>
            <small>{detail}</small>
          </article>
        ))}
      </section>}

      <Panel
        title="Focus + Review Analysis"
        eyebrow={`28 days ending ${format(trendEnd, "d MMM yyyy")}`}
      >
        {trendEnd > today || subDays(trendEnd, 27) < historyStart ? (
          <p className="subtle">A full 28-day window isn’t available for this week.</p>
        ) : !trendFocus && !trendReviews ? (
          <p className="subtle">No focus sessions or reviews recorded in this 28-day window.</p>
        ) : (
          <>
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
            strokeDasharray="7 5"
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
        <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-[color:var(--muted)]">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-[color:var(--chart-primary,#18c97b)]" />{" "}
            Focus minutes
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-black dark:bg-white" /> Reviews (dashed)
          </span>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer py-3">View daily values</summary>
          {trendDays.map(day => <p key={day.date}>{day.date}: {day.focusMinutes} min · {day.reviews} {day.reviews === 1 ? "review" : "reviews"}</p>)}
        </details>
        <GraphStats
          items={[
            {
              label: "28d focus",
              value: `${trendFocus} min`,
            },
            { label: "28d reviews", value: compact(trendReviews) },
            {
              label: "Daily avg",
              value: `${Math.round(trendFocus / 28)}m`,
            },
          ]}
        />
          </>
        )}
      </Panel>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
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
          className="min-w-0 [&>div:first-child]:flex-wrap"
          action={pomodoroAction}
        >
          {(pomodoroMode === "month" ? monthUnavailable : weekUnavailable) ? (
            <p className="subtle">Outside the available history.</p>
          ) : pomodoroMode === "month" ? (
            <div className="grid gap-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                    Focus
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                    {selectedMonthFocus} min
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
          className="min-w-0 [&>div:first-child]:flex-wrap"
          action={studyHoursAction}
        >
          {(studyHoursMode === "month" ? monthUnavailable : weekUnavailable) ? (
            <p className="subtle">Outside the available history.</p>
          ) : studyHoursMode === "month" ? (
            <div className="grid gap-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                    Total focus
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                    {formatHoursFromMinutes(monthlyStudyHours)}
                  </p>
                </div>
                <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                    First to last week
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                    {monthlyTrend === null ? "—" : (monthlyTrend > 0 ? "+" : "") + monthlyTrend + "%"}
                  </p>
                </div>
                <div className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                    Best week
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-[-0.08em]">
                    {formatHoursFromMinutes(maxMonthlyComparison)}
                  </p>
                </div>
              </div>
              <p className="subtle">Weeks can be partial. Change requires two weeks and a nonzero first week.</p>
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
                ariaLabel="Weekly focus hours over six weeks"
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
          className="min-w-0 [&>div:first-child]:flex-wrap"
          action={subjectAction}
        >
          {(subjectMode === "month" ? monthUnavailable : weekUnavailable) ? (
            <p className="subtle">Outside the available history.</p>
          ) : <>
          <div className="grid gap-3">
            {subjectTime.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm font-bold text-[color:var(--muted)]">
                No subject time recorded for this {subjectMode}.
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
                value: `${formatHoursFromMinutes(subjectMode === "month" ? selectedMonthFocus : selectedWeekFocus)}`,
              },
              {
                label: "Subjects",
                value: String(
                  subjectTime.filter(
                    (row) => row.name !== "Unassigned" && row.minutes > 0,
                  ).length,
                ),
              },
              {
                label: "Top subject",
                value:
                  subjectTime.find(
                    (row) => row.name !== "Unassigned" && row.minutes > 0,
                  )?.name ?? "None",
              },
            ]}
          />
          </>}
        </Panel>
      </section>
    </>
  );
}
