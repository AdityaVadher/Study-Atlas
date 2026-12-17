"use client";

import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  format,
  isSameDay,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Flame,
  Target,
  TimerReset,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { formatRange } from "@/lib/format-date";

type ActivityDay = {
  date: string;
  reviews: number;
  focusMinutes: number;
};

type PomodoroSession = {
  id: string;
  intention: string | null;
  focusMinutes: number;
  breakMinutes: number;
  completedAt: string;
};

type AnalyticsIcon = "cards" | "course" | "focus" | "streak" | "trophy";
type RingColor = "#7CFF6B" | "#F7D54A" | "#38BDF8" | "#F472B6" | "#3657ff";

const icons: Record<AnalyticsIcon, LucideIcon> = {
  cards: BrainCircuit,
  course: Target,
  focus: TimerReset,
  streak: Flame,
  trophy: Trophy,
};

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

function weekKey(date: Date) {
  return format(startOfWeek(date, { weekStartsOn: 1 }), "yyyy-MM-dd");
}

function weekLabel(date: Date) {
  const start = startOfWeek(date, { weekStartsOn: 1 });
  const end = addDays(start, 6);
  return formatRange(start, end);
}

function studyWindow(sessions: PomodoroSession[]) {
  if (sessions.length === 0) {
    return "No logged focus window";
  }

  const sorted = [...sessions].sort(
    (a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime(),
  );
  return `${format(parseISO(sorted[0].completedAt), "h:mm a")} - ${format(parseISO(sorted[sorted.length - 1].completedAt), "h:mm a")}`;
}

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const normalized = hour % 12 || 12;
  return `${normalized} ${suffix}`;
}

function averageFocusLabel(sessions: PomodoroSession[]) {
  if (sessions.length === 0) return "No sessions";
  const average = Math.round(
    sessions.reduce((sum, session) => sum + session.focusMinutes, 0) / sessions.length,
  );
  return `${average}m`;
}

function peakStudyHourLabel(sessions: PomodoroSession[]) {
  if (sessions.length === 0) return "No peak yet";
  const hourly = sessions.reduce<Record<number, number>>((acc, session) => {
    const hour = parseISO(session.completedAt).getHours();
    acc[hour] = (acc[hour] ?? 0) + session.focusMinutes;
    return acc;
  }, {});
  const peakHour = Object.entries(hourly).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
  return peakHour ? hourLabel(Number(peakHour[0])) : "No peak yet";
}

function Modal({
  title,
  subtitle,
  children,
  onClose,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-2 isolate z-50 overflow-hidden rounded-[1.75rem] border border-white/10 shadow-[0_28px_100px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:inset-5 sm:rounded-[2.25rem]">
      <div className="atlas-modal-backdrop absolute inset-0" />
      <div className="relative z-10 h-full overflow-y-auto p-4 sm:p-6">
      <div className="atlas-modal-panel mx-auto my-4 max-h-[calc(100vh-5.5rem)] w-full max-w-4xl overflow-y-auto rounded-[1.5rem] border border-white/80 p-5 shadow-[0_34px_120px_rgba(0,0,0,0.5)] dark:border-white/10 sm:my-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
              Advanced analytics
            </p>
            <h3 className="mt-1 text-2xl font-semibold text-[color:var(--foreground)]">{title}</h3>
            <p className="mt-1 text-sm text-[color:var(--foreground-soft)]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-2"
            aria-label="Close analytics"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
      </div>
    </div>
  );
}

export function AnalyticsInsightCard({
  label,
  value,
  detail,
  icon,
  progress,
  analytics,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: AnalyticsIcon;
  progress?: number;
  analytics: {
    title: string;
    subtitle: string;
    stats: Array<{ label: string; value: string | number }>;
    progressRows: Array<{ label: string; value: number; detail: string }>;
    notes: string[];
  };
}) {
  const [isOpen, setIsOpen] = useState(false);
  const Icon = icons[icon];

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 text-left shadow-[0_14px_38px_var(--shadow-color)] transition hover:-translate-y-0.5 hover:border-[color:var(--accent)]"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
            {label}
          </p>
          <Icon className="h-4 w-4 text-[color:var(--accent)]" />
        </div>
        <p className="mt-2 text-3xl font-semibold leading-none">{value}</p>
        <p className="mt-2 truncate text-xs text-[color:var(--muted)]">{detail}</p>
        {typeof progress === "number" ? (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[color:var(--panel)]">
            <div className="h-full rounded-full bg-[color:var(--chart-primary)]" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
          </div>
        ) : null}
      </button>

      {isOpen ? (
        <Modal title={analytics.title} subtitle={analytics.subtitle} onClose={() => setIsOpen(false)}>
          <div className="grid gap-4 md:grid-cols-3">
            {analytics.stats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                  {stat.label}
                </p>
                <p className="mt-2 text-3xl font-semibold">{stat.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-3">
            {analytics.progressRows.map((row) => (
              <div key={row.label} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{row.label}</span>
                  <span className="font-bold">{row.value}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                  <div className="h-full rounded-full bg-[color:var(--chart-primary)]" style={{ width: `${Math.min(100, Math.max(0, row.value))}%` }} />
                </div>
                <p className="mt-2 text-xs text-[color:var(--muted)]">{row.detail}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-2">
            {analytics.notes.map((note) => (
              <p key={note} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6 text-[color:var(--foreground-soft)]">
                {note}
              </p>
            ))}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

function RingButton({
  label,
  value,
  color,
  size = "sm",
  showLabelInside = true,
  onClick,
}: {
  label: string;
  value: number;
  color: RingColor;
  size?: "sm" | "lg";
  showLabelInside?: boolean;
  onClick: () => void;
}) {
  const safeValue = Math.max(0, Math.min(100, value));
  const dimensions = size === "lg" ? "h-40 w-40" : "h-[4.7rem] w-[4.7rem]";
  const inner = size === "lg" ? "h-[7.75rem] w-[7.75rem]" : "h-[3.35rem] w-[3.35rem]";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`grid ${dimensions} place-items-center rounded-full p-2 transition hover:scale-[1.03]`}
      style={{
        background: `conic-gradient(${color} ${safeValue}%, rgba(255,255,255,0.09) 0)`,
      }}
      aria-label={`${label} analytics`}
    >
      <span className={`grid ${inner} place-items-center rounded-full bg-[#08090b] text-center text-white shadow-[inset_0_0_28px_rgba(255,255,255,0.05)]`}>
        <span>
          <span className={size === "lg" ? "block text-4xl font-semibold leading-none" : "block text-base font-semibold leading-none"}>
            {safeValue}
          </span>
          {showLabelInside ? (
            <span className="mt-1 block text-[0.58rem] font-bold uppercase tracking-[0.18em] text-white/60">
              {label}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

export function ActivityRingsPanel({
  readiness,
  rings,
}: {
  readiness: number;
  rings: Array<{
    label: string;
    value: number;
    color: RingColor;
    analytics: {
      title: string;
      subtitle: string;
      stats: Array<{ label: string; value: string | number }>;
      progressRows: Array<{ label: string; value: number; detail: string }>;
      notes: string[];
    };
  }>;
}) {
  const [active, setActive] = useState<null | (typeof rings)[number]>(null);

  return (
    <>
      <section className="self-start overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#050608] p-4 text-white shadow-[0_22px_70px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-white/55">
              Activity health
            </p>
            <h3 className="mt-1 text-xl font-semibold">Readiness rings</h3>
          </div>
          <Trophy className="h-5 w-5 text-[#7CFF6B]" />
        </div>
        <div className="mt-5 grid place-items-center">
          <RingButton
            label="Ready"
            value={readiness}
            color="#3657ff"
            size="lg"
            onClick={() => setActive(rings[0] ?? null)}
          />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          {rings.map((ring) => (
            <div key={ring.label} className="grid place-items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.035] px-3 py-3">
              <RingButton {...ring} showLabelInside={false} onClick={() => setActive(ring)} />
              <div className="text-center">
                <p className="text-xs font-semibold text-white/72">{ring.label}</p>
                <p className="mt-0.5 text-[0.58rem] font-bold uppercase tracking-[0.16em] text-white/50">
                  {ring.value}% done
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 grid gap-2">
          {rings.map((ring) => (
            <button
              key={ring.label}
              type="button"
              onClick={() => setActive(ring)}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-2 text-xs text-white/68">
                <span className="h-2 w-2 rounded-full" style={{ background: ring.color }} />
                {ring.label}
              </span>
              <span className="text-sm font-bold">{ring.value}%</span>
            </button>
          ))}
        </div>
      </section>

      {active ? (
        <Modal
          title={active.analytics.title}
          subtitle={active.analytics.subtitle}
          onClose={() => setActive(null)}
        >
          <div className="grid gap-4 md:grid-cols-3">
            {active.analytics.stats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                  {stat.label}
                </p>
                <p className="mt-2 text-3xl font-semibold">{stat.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-3">
            {active.analytics.progressRows.map((row) => (
              <div key={row.label} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{row.label}</span>
                  <span className="font-bold">{row.value}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                  <div className="h-full rounded-full bg-[color:var(--chart-primary)]" style={{ width: `${Math.min(100, Math.max(0, row.value))}%` }} />
                </div>
                <p className="mt-2 text-xs text-[color:var(--muted)]">{row.detail}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-2">
            {active.analytics.notes.map((note) => (
              <p key={note} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6 text-[color:var(--foreground-soft)]">
                {note}
              </p>
            ))}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export function WeeklyActivityExplorer({
  days,
  sessions,
}: {
  days: ActivityDay[];
  sessions: PomodoroSession[];
}) {
  const weeks = useMemo(() => {
    const byWeek = new Map<string, ActivityDay[]>();
    days.forEach((day) => {
      const key = weekKey(parseISO(day.date));
      byWeek.set(key, [...(byWeek.get(key) ?? []), day]);
    });

    return [...byWeek.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, weekDays]) => {
        const start = parseISO(key);
        const normalized = Array.from({ length: 7 }, (_, index) => {
          const date = format(addDays(start, index), "yyyy-MM-dd");
          return weekDays.find((day) => day.date === date) ?? { date, reviews: 0, focusMinutes: 0 };
        });
        return { key, start, days: normalized };
      });
  }, [days]);
  const initialWeekIndex = useMemo(() => {
    const lastUsefulWeek = weeks.findLastIndex((week) => {
      const activeDays = week.days.filter((day) => day.reviews > 0 || day.focusMinutes > 0).length;
      return activeDays >= 2;
    });

    return lastUsefulWeek >= 0 ? lastUsefulWeek : Math.max(0, weeks.length - 1);
  }, [weeks]);
  const [weekIndex, setWeekIndex] = useState(initialWeekIndex);
  const [isOpen, setIsOpen] = useState(false);
  const currentWeek = weeks[weekIndex] ?? weeks[0];
  const previousWeek = weeks[weekIndex - 1];
  const currentSessions = sessions.filter((session) =>
    currentWeek?.days.some((day) => isSameDay(parseISO(day.date), parseISO(session.completedAt))),
  );
  const currentReviews = currentWeek?.days.reduce((sum, day) => sum + day.reviews, 0) ?? 0;
  const currentFocus = currentWeek?.days.reduce((sum, day) => sum + day.focusMinutes, 0) ?? 0;
  const previousFocus = previousWeek?.days.reduce((sum, day) => sum + day.focusMinutes, 0) ?? 0;
  const previousReviews = previousWeek?.days.reduce((sum, day) => sum + day.reviews, 0) ?? 0;
  const maxReviews = Math.max(1, ...(currentWeek?.days.map((day) => day.reviews) ?? [0]));
  const maxFocus = Math.max(1, ...(currentWeek?.days.map((day) => day.focusMinutes) ?? [0]));
  const monthStart = startOfMonth(currentWeek?.start ?? new Date());
  const monthEnd = endOfMonth(currentWeek?.start ?? new Date());
  const monthDays = Array.from(
    { length: differenceInCalendarDays(monthEnd, monthStart) + 1 },
    (_, index) => {
      const date = format(addDays(monthStart, index), "yyyy-MM-dd");
      return days.find((day) => day.date === date) ?? { date, reviews: 0, focusMinutes: 0 };
    },
  );
  const monthlySessions = sessions.filter((session) => {
    const completedAt = parseISO(session.completedAt);
    return completedAt >= monthStart && completedAt <= monthEnd;
  });
  const hourly = currentSessions.reduce<Record<number, number>>((acc, session) => {
    const hour = parseISO(session.completedAt).getHours();
    acc[hour] = (acc[hour] ?? 0) + session.focusMinutes;
    return acc;
  }, {});
  const peakHour = Object.entries(hourly).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
  const weeklyAverage = averageFocusLabel(currentSessions);
  const monthlyAverage = averageFocusLabel(monthlySessions);
  const monthlyPeak = peakStudyHourLabel(monthlySessions);

  return (
    <>
      <section className="min-w-0 self-start overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#050608] p-4 text-white shadow-[0_22px_70px_rgba(0,0,0,0.35)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setIsOpen(true)} className="text-left">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-white/55">
              Weekly activity
            </p>
            <h3 className="mt-1 text-lg font-semibold">Reviews + Pomodoro</h3>
            <p className="mt-0.5 text-xs text-white/60">
              Click for monthly heatmap and comparison.
            </p>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekIndex((index) => Math.max(0, index - 1))}
              disabled={weekIndex <= 0}
              className="rounded-full border border-white/10 bg-white/[0.06] p-2 disabled:opacity-40"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-28 text-center text-xs font-bold text-white/50">
              {currentWeek ? weekLabel(currentWeek.start) : "No data"}
            </span>
            <button
              type="button"
              onClick={() => setWeekIndex((index) => Math.min(weeks.length - 1, index + 1))}
              disabled={weekIndex >= weeks.length - 1}
              className="rounded-full border border-white/10 bg-white/[0.06] p-2 disabled:opacity-40"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button type="button" onClick={() => setIsOpen(true)} className="grid w-full gap-3 text-left">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-2.5">
              <p className="text-xl font-semibold">{currentFocus}m</p>
              <p className="text-[0.68rem] text-white/60">Studied</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-2.5">
              <p className="text-xl font-semibold">{currentReviews}</p>
              <p className="text-[0.68rem] text-white/60">Reviews</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-2.5">
              <p className="text-xl font-semibold">{currentSessions.length}</p>
              <p className="text-[0.68rem] text-white/60">Sessions</p>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/52">Main time</p>
              <p className="mt-1 text-lg font-semibold">{peakHour ? hourLabel(Number(peakHour[0])) : "No peak"}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/52">Avg block</p>
              <p className="mt-1 text-lg font-semibold">{weeklyAverage}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/52">Window</p>
              <p className="mt-1 truncate text-lg font-semibold">{studyWindow(currentSessions)}</p>
            </div>
          </div>

          <div className="grid h-40 grid-cols-7 items-end gap-2 rounded-2xl border border-white/10 bg-white/[0.035] p-3">
            {currentWeek?.days.map((day) => (
              <div key={day.date} className="grid h-full grid-rows-[1fr_auto] gap-1" title={`${day.date}: ${day.reviews} reviews, ${day.focusMinutes} focus min`}>
                <div className="flex h-full items-end justify-center gap-1">
                  <span
                    className="w-3 rounded-t-md bg-[#7CFF6B] shadow-[0_0_18px_rgba(124,255,107,0.22)]"
                    style={{ height: day.reviews > 0 ? `${Math.max(14, (day.reviews / maxReviews) * 100)}%` : "4px" }}
                  />
                  <span
                    className="w-3 rounded-t-md bg-[#38BDF8] shadow-[0_0_18px_rgba(56,189,248,0.22)]"
                    style={{ height: day.focusMinutes > 0 ? `${Math.max(14, (day.focusMinutes / maxFocus) * 100)}%` : "4px" }}
                  />
                </div>
                <span className="mt-1 text-center text-[0.62rem] text-white/40">
                  {format(parseISO(day.date), "EEE")}
                </span>
              </div>
            ))}
          </div>
        </button>
      </section>

      {isOpen ? (
        <Modal
          title={`Weekly activity · ${currentWeek ? weekLabel(currentWeek.start) : "No data"}`}
          subtitle={`${currentFocus} study minutes, ${currentReviews} reviews, ${currentSessions.length} Pomodoro sessions.`}
          onClose={() => setIsOpen(false)}
        >
          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Study window</p>
              <p className="mt-2 text-xl font-semibold">{studyWindow(currentSessions)}</p>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Focus delta</p>
              <p className="mt-2 text-xl font-semibold">{currentFocus - previousFocus >= 0 ? "+" : ""}{currentFocus - previousFocus}m</p>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Review delta</p>
              <p className="mt-2 text-xl font-semibold">{currentReviews - previousReviews >= 0 ? "+" : ""}{currentReviews - previousReviews}</p>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Peak time</p>
              <p className="mt-2 text-xl font-semibold">{peakHour ? hourLabel(Number(peakHour[0])) : "No peak yet"}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Weekly average block</p>
              <p className="mt-2 text-2xl font-semibold">{weeklyAverage}</p>
              <p className="mt-1 text-xs text-[color:var(--foreground-soft)]">Average completed Pomodoro duration this week.</p>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Monthly main time</p>
              <p className="mt-2 text-2xl font-semibold">{monthlyPeak}</p>
              <p className="mt-1 text-xs text-[color:var(--foreground-soft)]">Most productive hour by total focus minutes.</p>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Monthly average block</p>
              <p className="mt-2 text-2xl font-semibold">{monthlyAverage}</p>
              <p className="mt-1 text-xs text-[color:var(--foreground-soft)]">{monthlySessions.length} completed sessions in this month.</p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_0.9fr]">
            <section className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <h4 className="text-lg font-semibold">{format(currentWeek?.start ?? new Date(), "MMMM")} heatmap</h4>
              <div className="mt-4 grid grid-cols-7 gap-1.5">
                {monthDays.map((day) => {
                  const intensity = Math.min(100, day.focusMinutes + day.reviews * 15);
                  return (
                    <span
                      key={day.date}
                      title={`${day.date}: ${day.focusMinutes}m focus, ${day.reviews} reviews`}
                      className="aspect-square rounded-md border border-[color:var(--border-soft)]"
                      style={{
                        background:
                          intensity > 60
                            ? "var(--accent)"
                            : intensity > 25
                              ? "var(--heat-3)"
                              : intensity > 0
                                ? "var(--heat-2)"
                                : "var(--panel-strong)",
                      }}
                    />
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <h4 className="text-lg font-semibold">Session time bands</h4>
              <div className="mt-4 grid gap-2">
                {Object.entries(hourly).length === 0 ? (
                  <p className="text-sm text-[color:var(--muted)]">Complete Pomodoro sessions to build your time-of-day pattern.</p>
                ) : null}
                {Object.entries(hourly)
                  .sort(([a], [b]) => Number(a) - Number(b))
                  .map(([hour, minutes]) => (
                    <div key={hour}>
                      <div className="flex items-center justify-between text-xs">
                        <span>{hourLabel(Number(hour))}</span>
                        <span>{minutes}m</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                        <div className="h-full rounded-full bg-[color:var(--chart-primary)]" style={{ width: `${percent(minutes, currentFocus)}%` }} />
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
