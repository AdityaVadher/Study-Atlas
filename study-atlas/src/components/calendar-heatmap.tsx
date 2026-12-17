"use client";

import {
  addDays,
  endOfMonth,
  format,
  isBefore,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  Award,
  Check,
  Clock3,
  Flame,
  LockKeyhole,
  Plus,
  Star,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import type { ReviewCalendarData, StudyDayRecord, StudyTaskRecord } from "@/lib/types";
import { formatDay } from "@/lib/format-date";

type CalendarView = "daily" | "weekly" | "monthly";
type CalendarDayCell = ReviewCalendarData["days"][number] & { kind: "day" };
type CalendarPlaceholderCell = { kind: "placeholder"; key: string };
type CalendarCell = CalendarDayCell | CalendarPlaceholderCell;

const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dateKey(date = new Date()) {
  return format(date, "yyyy-MM-dd");
}

function intensity(reviews: number) {
  if (reviews >= 8) return "bg-[color:var(--accent)] text-white";
  if (reviews >= 5) return "bg-[color:var(--heat-3)]";
  if (reviews >= 3) return "bg-[color:var(--heat-2)]";
  if (reviews >= 1) return "bg-[color:var(--heat-1)]";
  return "bg-[color:var(--panel)]";
}

function isDarkIntensity(reviews: number) {
  return reviews >= 8;
}

function emptyStudyDay(date: string): StudyDayRecord {
  return {
    date,
    target: "",
    studied: "",
    completed: false,
    tasks: [],
    rolledFromDate: null,
    updatedAt: new Date().toISOString(),
  };
}

function sortTasks(tasks: StudyTaskRecord[]) {
  return [...tasks].sort((a, b) => {
    const aImportant = a.priority === "important" || Boolean(a.carriedFromDate);
    const bImportant = b.priority === "important" || Boolean(b.carriedFromDate);
    if (aImportant !== bImportant) return aImportant ? -1 : 1;
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return 0;
  });
}

function makeDayCell(
  date: string,
  dayMap: Map<string, ReviewCalendarData["days"][number]>,
): CalendarDayCell {
  return {
    ...(dayMap.get(date) ?? { date, reviews: 0, averageRating: 0 }),
    kind: "day",
  };
}

function monthCells(
  anchor: Date,
  dayMap: Map<string, ReviewCalendarData["days"][number]>,
): CalendarCell[] {
  const firstDay = startOfMonth(anchor);
  const lastDay = endOfMonth(anchor);
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const dayCount = Number(format(lastDay, "d"));
  const baseCells = leadingBlanks + dayCount;
  const trailingBlanks = Math.max(
    (7 - (baseCells % 7)) % 7,
    baseCells <= 35 ? 35 - baseCells : 0,
  );

  return [
    ...Array.from({ length: leadingBlanks }, (_, index) => ({
      kind: "placeholder" as const,
      key: `leading-${format(firstDay, "yyyy-MM")}-${index}`,
    })),
    ...Array.from({ length: dayCount }, (_, index) =>
      makeDayCell(format(addDays(firstDay, index), "yyyy-MM-dd"), dayMap),
    ),
    ...Array.from({ length: trailingBlanks }, (_, index) => ({
      kind: "placeholder" as const,
      key: `trailing-${format(firstDay, "yyyy-MM")}-${index}`,
    })),
  ];
}

export function CalendarHeatmap({
  calendar,
  interactive = false,
}: {
  calendar: ReviewCalendarData;
  interactive?: boolean;
}) {
  const router = useRouter();
  const todayKey = dateKey();
  const [view, setView] = useState<CalendarView>(interactive ? "monthly" : "monthly");
  const [selectedDate, setSelectedDate] = useState<string | null>(interactive ? todayKey : null);
  const [modalDate, setModalDate] = useState<string | null>(null);
  const [tasks, setTasks] = useState<StudyTaskRecord[]>([]);
  const [newTask, setNewTask] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const studyDayMap = useMemo(
    () => new Map(calendar.studyDays.map((day) => [day.date, day])),
    [calendar.studyDays],
  );
  const pomodoroDayMap = useMemo(
    () => new Map(calendar.pomodoro.days.map((day) => [day.date, day])),
    [calendar.pomodoro.days],
  );
  const dayMap = useMemo(() => new Map(calendar.days.map((day) => [day.date, day])), [calendar.days]);
  const selectedStudyDay = modalDate ? studyDayMap.get(modalDate) ?? emptyStudyDay(modalDate) : null;
  const visibleDays = useMemo<CalendarCell[]>(() => {
    if (!interactive) {
      return calendar.days.map((day) => ({ ...day, kind: "day" }));
    }

    const anchor = parseISO(selectedDate ?? todayKey);

    if (view === "daily") {
      return [makeDayCell(format(anchor, "yyyy-MM-dd"), dayMap)];
    }

    if (view === "weekly") {
      const weekStart = startOfWeek(anchor, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, index) =>
        makeDayCell(format(addDays(weekStart, index), "yyyy-MM-dd"), dayMap),
      );
    }

    return monthCells(anchor, dayMap);
  }, [calendar.days, dayMap, interactive, selectedDate, todayKey, view]);
  const visibleMonthLabel = format(
    startOfMonth(parseISO(selectedDate ?? todayKey)),
    "MMMM yyyy",
  );
  const levelProgress = Math.min(
    100,
    Math.round((calendar.experiencePoints / calendar.nextLevelExperience) * 100),
  );
  const questProgress = Math.min(
    100,
    Math.round((calendar.weeklyQuest.progress / calendar.weeklyQuest.target) * 100),
  );
  const openTasks = calendar.studyDays.reduce(
    (total, day) => total + day.tasks.filter((task) => !task.completed).length,
    0,
  );

  function openStudyDay(date: string) {
    if (!interactive) {
      return;
    }

    const day = studyDayMap.get(date) ?? emptyStudyDay(date);
    setSelectedDate(date);
    setModalDate(date);
    setTasks(sortTasks(day.tasks));
    setNewTask("");
    setError(null);
  }

  function addTask() {
    const text = newTask.trim();
    if (!text) return;

    setTasks((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        text,
        completed: false,
        carriedFromDate: null,
        priority: "normal",
      },
    ]);
    setNewTask("");
  }

  function toggleTask(id: string) {
    setTasks((current) =>
      sortTasks(
        current.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task)),
      ),
    );
  }

  function deleteTask(id: string) {
    setTasks((current) => current.filter((task) => task.id !== id));
  }

  function saveSelectedDay() {
    if (!modalDate) {
      return;
    }

    setError(null);
    startTransition(() => {
      void fetch("/api/study-days", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: modalDate,
          tasks,
        }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Study day save failed.");
          }
          setModalDate(null);
          router.refresh();
        })
        .catch((saveError: unknown) => {
          setError(saveError instanceof Error ? saveError.message : "Study day save failed.");
        });
    });
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 md:grid-cols-5">
        <div className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <p className="text-sm text-[color:var(--muted)]">Current Streak</p>
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="text-4xl font-semibold">{calendar.currentStreak}</p>
            <Flame className="mb-1 h-6 w-6 text-[color:var(--accent)]" />
          </div>
        </div>
        <div className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <p className="text-sm text-[color:var(--muted)]">Longest Streak</p>
          <p className="mt-3 text-4xl font-semibold">{calendar.longestStreak}</p>
        </div>
        <div className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <p className="text-sm text-[color:var(--muted)]">XP</p>
          <p className="mt-3 text-4xl font-semibold">{calendar.experiencePoints}</p>
        </div>
        <div className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <p className="text-sm text-[color:var(--muted)]">Level</p>
          <p className="mt-3 text-4xl font-semibold">{calendar.level}</p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[color:var(--panel)]">
            <div
              className="h-full rounded-full bg-[color:var(--chart-primary)]"
              style={{ width: `${levelProgress}%` }}
            />
          </div>
        </div>
        <div className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <p className="text-sm text-[color:var(--muted)]">Pomodoro Today</p>
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="text-4xl font-semibold">{calendar.pomodoro.todaySessions}</p>
            <Clock3 className="mb-1 h-6 w-6 text-[color:var(--accent)]" />
          </div>
          <p className="mt-2 text-xs text-[color:var(--muted)]">
            {calendar.pomodoro.todayMinutes} focused min
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_20px_60px_var(--shadow-color)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--muted)]">
              Study Planner
            </p>
            <h3 className="mt-2 text-2xl font-semibold">
              {interactive && view === "monthly" ? visibleMonthLabel : interactive ? "Your study calendar" : "Your flashcard season"}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {interactive ? (
              <div className="rounded-full border border-[color:var(--border-soft)] px-4 py-2 text-sm text-[color:var(--muted)]">
                {openTasks} open task{openTasks === 1 ? "" : "s"}
              </div>
            ) : (
              <div className="rounded-full border border-[color:var(--border-soft)] px-4 py-2 text-sm text-[color:var(--muted)]">
                {calendar.totalReviews} total reviews
              </div>
            )}
            {interactive ? (
              <div className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-1">
                {(["daily", "weekly", "monthly"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setView(option)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      view === option
                        ? "bg-[color:var(--accent)] text-white"
                        : "text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {interactive && (view === "monthly" || view === "weekly") ? (
          <div className="mt-6 grid grid-cols-7 gap-2 px-1 text-center text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
            {weekdayLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        ) : null}

        <div
          className={`grid gap-2 ${
            interactive && (view === "monthly" || view === "weekly") ? "mt-2" : "mt-6"
          } ${
            view === "daily" && interactive
              ? "grid-cols-1"
              : (view === "weekly" || view === "monthly") && interactive
                ? "grid-cols-7"
                : "grid-cols-7 sm:grid-cols-12"
          }`}
        >
          {visibleDays.map((day) => {
            if (day.kind === "placeholder") {
              return (
                <div
                  key={day.key}
                  className="min-h-[8.75rem] rounded-lg border border-dashed border-[color:var(--border-soft)] bg-[color:var(--panel)] opacity-40"
                  aria-hidden="true"
                />
              );
            }

            const studyDay = studyDayMap.get(day.date);
            const pomodoroDay = pomodoroDayMap.get(day.date);
            const parsedDate = parseISO(day.date);
            const taskCount = studyDay?.tasks.length ?? 0;
            const openTaskCount = studyDay?.tasks.filter((task) => !task.completed).length ?? 0;
            const sortedDayTasks = sortTasks(studyDay?.tasks ?? []);
            const hasCarryForward = Boolean(studyDay?.tasks.some((task) => !task.completed && task.carriedFromDate));
            const hasImportant = Boolean(studyDay?.tasks.some((task) => task.priority === "important" || task.carriedFromDate));
            const hasOverdue = Boolean(
              studyDay?.tasks.some((task) => !task.completed) &&
                isBefore(parsedDate, parseISO(todayKey)),
            );
            const hasDarkBackground = !hasOverdue && !hasCarryForward && isDarkIntensity(day.reviews);
            const showMonthLabel =
              view === "monthly" && format(parsedDate, "d") === "1";
            const Component = interactive ? "button" : "div";
            const dayCardClass = hasOverdue
              ? "border-red-400 bg-red-50 text-red-950"
              : hasCarryForward
                ? "border-yellow-400 bg-yellow-50 text-yellow-950 shadow-[0_16px_38px_rgba(234,179,8,0.16)]"
                : `${intensity(day.reviews)} border-[color:var(--border-soft)]`;

            return (
              <Component
                key={day.date}
                type={interactive ? "button" : undefined}
                onClick={interactive ? () => openStudyDay(day.date) : undefined}
                className={`relative min-h-[8.75rem] rounded-lg border p-2 text-left text-[11px] transition ${
                  dayCardClass
                } ${hasImportant ? "ring-2 ring-yellow-400/70" : ""} ${
                  interactive ? "hover:-translate-y-0.5 hover:border-[color:var(--accent)]" : ""
                } ${isToday(parsedDate) ? "ring-2 ring-[color:var(--accent)]" : ""}`}
                title={`${day.date}: ${day.reviews} reviews, ${taskCount} tasks, ${pomodoroDay?.sessions ?? 0} Pomodoro sessions`}
              >
                <div className="grid h-full min-h-[7.75rem] grid-rows-[auto_auto_1fr_auto] gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-semibold ${hasOverdue ? "text-red-950" : hasCarryForward ? "text-yellow-950" : hasDarkBackground ? "text-white" : "text-[color:var(--foreground)]"}`}>
                      {format(parsedDate, view === "daily" ? "EEEE, d MMM" : "d")}
                    </span>
                    <span className={hasOverdue ? "font-semibold text-red-800" : hasCarryForward ? "font-semibold text-yellow-800" : hasDarkBackground ? "font-semibold text-white/85" : "text-[color:var(--foreground-soft)]"}>{day.reviews || ""}</span>
                  </div>
                  <p className={`min-h-[0.8rem] text-[10px] font-bold uppercase tracking-[0.16em] ${showMonthLabel ? "" : "invisible"} ${hasOverdue ? "text-red-800" : hasCarryForward ? "text-yellow-800" : hasDarkBackground ? "text-white/70" : "text-[color:var(--accent)]"}`}>
                      {format(parsedDate, "MMM")}
                  </p>
                  {taskCount > 0 ? (
                    <div className="min-h-[3.4rem] space-y-1">
                      <p className={`line-clamp-2 text-xs ${hasOverdue ? "font-medium text-red-700" : hasCarryForward ? "font-semibold text-yellow-900" : hasDarkBackground ? "font-medium text-white/88" : "text-[color:var(--foreground)]"}`}>
                        {hasCarryForward ? "Carried forward: " : hasImportant ? "Most important: " : ""}
                        {sortedDayTasks[0]?.text}
                      </p>
                      <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${hasOverdue ? "text-red-900" : hasCarryForward ? "text-yellow-900" : hasDarkBackground ? "text-white/80" : "text-[color:var(--foreground-soft)]"}`}>
                        {openTaskCount}/{taskCount} open
                      </p>
                    </div>
                  ) : (
                    <span className={`min-h-[3.4rem] ${hasOverdue ? "text-red-800" : hasCarryForward ? "text-yellow-800" : hasDarkBackground ? "text-white/70" : "text-[color:var(--muted)]"}`}>No tasks</span>
                  )}
                  <div className="min-h-[2.35rem]">
                    {pomodoroDay && pomodoroDay.sessions > 0 ? (
                    <p className="inline-flex items-center gap-1 rounded-full bg-[color:var(--accent-soft)] px-2 py-1 text-[10px] font-bold text-[color:var(--accent)]">
                      <Clock3 className="h-3 w-3" />
                      {pomodoroDay.sessions} pom · {pomodoroDay.minutes}m
                    </p>
                    ) : null}
                  </div>
                </div>
              </Component>
            );
          })}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{calendar.weeklyQuest.title}</p>
                <p className="mt-1 text-sm text-[color:var(--muted)]">
                  {calendar.weeklyQuest.reward}
                </p>
              </div>
              <Trophy className="h-5 w-5 text-[color:var(--accent)]" />
            </div>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
              <div
                className="h-full rounded-full bg-[color:var(--chart-primary)]"
                style={{ width: `${questProgress}%` }}
              />
            </div>
            <p className="mt-3 text-sm text-[color:var(--foreground-soft)]">
              {calendar.weeklyQuest.progress}/{calendar.weeklyQuest.target} reviews
              {calendar.weeklyQuest.complete ? " complete" : ""}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {calendar.badges.map((badge) => {
              const progress = Math.min(100, Math.round((badge.progress / badge.target) * 100));
              return (
                <div
                  key={badge.title}
                  className="rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{badge.title}</p>
                      <p className="mt-1 text-xs leading-5 text-[color:var(--muted)]">
                        {badge.description}
                      </p>
                    </div>
                    {badge.unlocked ? (
                      <Award className="h-5 w-5 text-[color:var(--accent)]" />
                    ) : (
                      <LockKeyhole className="h-5 w-5 text-[color:var(--muted)]" />
                    )}
                  </div>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                    <div
                      className="h-full rounded-full bg-[color:var(--chart-primary)]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {interactive && selectedStudyDay ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-white/42 p-4 backdrop-blur-[2px] dark:bg-white/10"
          onClick={() => setModalDate(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[1.5rem] border border-white/80 bg-white p-5 text-black shadow-[0_30px_100px_rgba(31,50,48,0.22)] ring-1 ring-black/5 dark:border-white/15 dark:bg-[#f8fbfa] dark:text-black dark:shadow-[0_30px_100px_rgba(0,0,0,0.34)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#687875]">
                  Study tasks
                </p>
                <h3 className="mt-2 text-2xl font-semibold">
                  {format(parseISO(selectedStudyDay.date), "EEEE, d MMM")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalDate(null)}
                className="rounded-full border border-black/10 bg-white p-2 text-black transition hover:bg-[#f7fbfa]"
                aria-label="Close study day"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex gap-2">
              <input
                value={newTask}
                onChange={(event) => setNewTask(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTask();
                  }
                }}
                placeholder="Add a study task, e.g. Audit CH 3 questions"
                className="min-w-0 flex-1 rounded-xl border border-black/10 bg-[#f7fbfa] px-4 py-3 text-sm text-black outline-none focus:border-black"
              />
              <button
                type="button"
                onClick={addTask}
                className="inline-flex items-center gap-2 rounded-xl bg-black px-4 py-3 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>

            <div className="mt-5 grid gap-2">
              {sortTasks(tasks).map((task) => {
                const carriedForward = !task.completed && Boolean(task.carriedFromDate);
                const important = task.priority === "important" || Boolean(task.carriedFromDate);
                const overdue = !task.completed && isBefore(parseISO(selectedStudyDay.date), parseISO(todayKey));

                return (
                  <div
                    key={task.id}
                    className={`flex items-start gap-3 rounded-xl border p-3 ${
                      carriedForward
                          ? "border-yellow-400 bg-yellow-50 text-yellow-950 shadow-[0_12px_30px_rgba(234,179,8,0.16)]"
                        : important
                          ? "border-yellow-400/70 bg-yellow-50 text-yellow-950"
                        : overdue
                          ? "border-red-400/50 bg-red-500/10"
                          : "border-black/10 bg-[#f7fbfa] text-black"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTask(task.id)}
                      className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border ${
                        task.completed
                          ? "border-black bg-black text-white"
                          : "border-black/30"
                      }`}
                      aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                    >
                      {task.completed ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm leading-6 ${task.completed ? "text-[color:var(--muted)] line-through" : ""}`}>
                        {task.text}
                      </p>
                      {important ? (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-yellow-300/45 px-2 py-1 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-yellow-800 dark:text-yellow-200">
                          <Star className="h-3 w-3" />
                          {carriedForward ? "Carried forward" : "Most important"}
                          {task.carriedFromDate ? ` · carried from ${formatDay(task.carriedFromDate)}` : ""}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteTask(task.id)}
                      className="rounded-full p-2 text-[#687875] transition hover:bg-red-500/10 hover:text-red-500"
                      aria-label="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
              {tasks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-black/20 p-4 text-sm text-[#687875]">
                  No tasks yet. Add separate tasks and tick them off as you finish.
                </p>
              ) : null}
            </div>

            {tasks.some((task) => !task.completed) ? (
              <p className="mt-4 rounded-xl border border-black/10 bg-[#dff6f2] px-4 py-3 text-sm font-semibold leading-6 text-black">
                Unfinished tasks will carry forward to the next date as yellow “Most important” tasks.
              </p>
            ) : null}

            {error ? (
              <p className="mt-4 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
                {error}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalDate(null)}
                className="rounded-full border border-black/10 bg-white px-5 py-3 text-sm font-semibold text-black"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveSelectedDay}
                disabled={isPending}
                className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isPending ? "Saving..." : "Save tasks"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
