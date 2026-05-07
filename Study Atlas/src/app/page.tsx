import type { Metadata } from "next";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  Library,
  ListChecks,
  TimerReset,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { GoogleReminderCard } from "@/components/google-reminder-card";
import { ActivityRingsPanel, WeeklyActivityExplorer } from "@/components/overview-interactive";
import { getCurrentAccountUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your private Study Atlas dashboard for study progress, flashcards, notes, and revision planning.",
  robots: {
    index: false,
    follow: false,
  },
};

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, value));
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function miniHeatClass(value: number) {
  if (value >= 100) return "bg-[color:var(--accent)]";
  if (value >= 67) return "bg-[color:var(--heat-3)]";
  if (value >= 34) return "bg-[color:var(--heat-2)]";
  if (value > 0) return "bg-[color:var(--heat-1)]";
  return "bg-[color:var(--panel)]";
}

function queuePriorityClass(priority: "urgent" | "high" | "normal") {
  if (priority === "urgent") {
    return "border-red-400/40 bg-red-500/10 text-red-600";
  }

  if (priority === "high") {
    return "border-orange-400/40 bg-orange-400/15 text-orange-700";
  }

  return "border-[color:var(--border-soft)] bg-[color:var(--panel)] text-[color:var(--foreground-soft)]";
}

function ProgressBar({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail?: string;
}) {
  const width = clampPercent(value);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-[color:var(--foreground-soft)]">{label}</span>
        <span className="font-bold text-[color:var(--foreground)]">{width}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[color:var(--panel)]">
        <div className="h-full rounded-full bg-[color:var(--accent)]" style={{ width: `${width}%` }} />
      </div>
      {detail ? <p className="mt-1 text-[0.68rem] text-[color:var(--muted)]">{detail}</p> : null}
    </div>
  );
}

export default async function Home() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getOverviewDataForUser } = await import("@/lib/materials");
  const data = await getOverviewDataForUser(user.id);
  const activeProvider =
    data.dashboard.llm.providers.find((provider) => provider.provider === data.dashboard.llm.provider)
      ?.label ?? "LLM";
  const stats = data.dashboard.stats;
  const calendar = data.calendar;
  const courseTrack = data.courseTrack;
  const settings = data.settings;
  const examSources = stats.papers + stats.questionBanks;
  const studyGuideCount = data.dashboard.studyGuides.length;
  const taskTotals = calendar.studyDays.reduce(
    (total, day) => {
      day.tasks.forEach((task) => {
        total.all += 1;
        if (task.completed) total.done += 1;
        if (!task.completed) total.open += 1;
        if (task.priority === "important" || task.carriedFromDate) total.important += 1;
      });
      return total;
    },
    { all: 0, done: 0, important: 0, open: 0 },
  );
  const flashcardHealth = stats.totalCards ? percent(stats.totalCards - stats.dueCards, stats.totalCards) : 100;
  const focusTargetMinutes = settings.dailyFocusMinutes;
  const focusTodayPercent = percent(calendar.pomodoro.todayMinutes, focusTargetMinutes);
  const taskCompletion = percent(taskTotals.done, taskTotals.all);
  const readinessScore = Math.round(
    courseTrack.stats.completionPercent * 0.34 +
      flashcardHealth * 0.24 +
      Math.min(calendar.currentStreak, 7) * 3 +
      Math.min(focusTodayPercent, 100) * 0.14 +
      taskCompletion * 0.07,
  );
  const pomodoroByDate = new Map(calendar.pomodoro.days.map((day) => [day.date, day]));
  const activityDays = calendar.days.map((day) => ({
    date: day.date,
    reviews: day.reviews,
    focusMinutes: pomodoroByDate.get(day.date)?.minutes ?? 0,
  }));
  const courseCells = courseTrack.subjects.flatMap((subject) =>
    subject.chapters.map((chapter) => {
      const done =
        Number(chapter.lectureDone) +
        Number(chapter.revision1Done) +
        Number(chapter.revision2Done) +
        Number(chapter.revision3Done);
      return {
        id: chapter.id,
        title: `${subject.name}: ${chapter.title}`,
        completion: Math.round((done / 4) * 100),
      };
    }),
  );
  const subjectRows = courseTrack.subjects.map((subject) => {
    const steps = subject.chapters.length * 4;
    const done = subject.chapters.reduce(
      (total, chapter) =>
        total +
        Number(chapter.lectureDone) +
        Number(chapter.revision1Done) +
        Number(chapter.revision2Done) +
        Number(chapter.revision3Done),
      0,
    );

    return {
      id: subject.id,
      name: subject.name,
      chapters: subject.chapters.length,
      percent: percent(done, steps),
    };
  });
  const topTopics = data.dashboard.topicInsights.slice(0, 5);
  const dueCards = data.dashboard.dueCards.slice(0, 4);
  const revisionQueue = data.revisionQueue;
  const ringCards = [
    {
      label: "Course",
      value: courseTrack.stats.completionPercent,
      color: "#7CFF6B" as const,
      analytics: {
        title: "Course progression",
        subtitle: "Lecture and revision completion across all tracked chapters.",
        stats: [
          { label: "Subjects", value: courseTrack.stats.subjects },
          { label: "Chapters", value: courseTrack.stats.chapters },
          { label: "Steps done", value: `${courseTrack.stats.completedSteps}/${courseTrack.stats.totalSteps || 0}` },
        ],
        progressRows: [
          { label: "Lecture completion", value: courseTrack.stats.lecturePercent, detail: "Chapters with lecture checkbox complete." },
          { label: "Revision completion", value: courseTrack.stats.revisionPercent, detail: "Revision 1, 2, and 3 progress combined." },
          { label: "Overall syllabus", value: courseTrack.stats.completionPercent, detail: "Weighted equally across lecture and revision steps." },
        ],
        notes: [
          "Use this card to see whether you are moving through the syllabus or only revising isolated areas.",
          "The fastest improvement comes from adding missing chapters and completing lecture checkpoints first.",
        ],
      },
    },
    {
      label: "Cards",
      value: flashcardHealth,
      color: "#F7D54A" as const,
      analytics: {
        title: "Flashcard queue health",
        subtitle: "A lower due pile means your spaced repetition is under control.",
        stats: [
          { label: "Due now", value: stats.dueCards },
          { label: "Total cards", value: stats.totalCards },
          { label: "Healthy", value: `${flashcardHealth}%` },
        ],
        progressRows: [
          { label: "Queue health", value: flashcardHealth, detail: `${Math.max(0, stats.totalCards - stats.dueCards)} cards are not currently due.` },
          { label: "Weekly quest", value: percent(calendar.weeklyQuest.progress, calendar.weeklyQuest.target), detail: `${calendar.weeklyQuest.progress}/${calendar.weeklyQuest.target} reviews this week.` },
        ],
        notes: [
          stats.dueCards > 0 ? "Clear due cards before creating many new cards, otherwise the review pile will keep swelling." : "No due cards right now. Good moment to create or upgrade cards.",
          "For CA Final, descriptive cards should be reviewed for structure, keywords, and legal phrasing, not one-line recall only.",
        ],
      },
    },
    {
      label: "Streak",
      value: Math.min(100, percent(calendar.currentStreak, 7)),
      color: "#F472B6" as const,
      analytics: {
        title: "Consistency streak",
        subtitle: "Tracks review consistency, not passive reading.",
        stats: [
          { label: "Current", value: `${calendar.currentStreak}d` },
          { label: "Best", value: `${calendar.longestStreak}d` },
          { label: "XP", value: compactNumber(calendar.experiencePoints) },
        ],
        progressRows: [
          { label: "7-day streak goal", value: Math.min(100, percent(calendar.currentStreak, 7)), detail: "A 7-day streak is the first stability target." },
          { label: "Level progress", value: percent(calendar.experiencePoints, calendar.nextLevelExperience), detail: `${calendar.experiencePoints}/${calendar.nextLevelExperience} XP toward next level.` },
        ],
        notes: [
          "Streaks are intentionally based on active review so the dashboard rewards revision, not app-opening.",
          "If the streak drops, use the Calendar page to rebuild with small daily review tasks.",
        ],
      },
    },
    {
      label: "Focus",
      value: Math.min(100, focusTodayPercent),
      color: "#38BDF8" as const,
      analytics: {
        title: "Pomodoro focus",
        subtitle: "Tracks actual completed focus blocks from the Pomodoro tab.",
        stats: [
          { label: "Today", value: `${calendar.pomodoro.todayMinutes}m` },
          { label: "This week", value: `${calendar.pomodoro.weekMinutes}m` },
          { label: "All time", value: `${calendar.pomodoro.totalMinutes}m` },
        ],
        progressRows: [
          { label: "Daily focus target", value: Math.min(100, focusTodayPercent), detail: `${calendar.pomodoro.todayMinutes}/${focusTargetMinutes} minutes today.` },
          { label: "Weekly sessions", value: Math.min(100, percent(calendar.pomodoro.weekSessions, settings.weeklyPomodoroTarget)), detail: `${calendar.pomodoro.weekSessions}/${settings.weeklyPomodoroTarget} sessions this week.` },
        ],
        notes: [
          "Only completed focus blocks are counted, so skipped or reset timers do not inflate the number.",
          "Click the weekly activity chart for time-window and week-over-week focus analysis.",
        ],
      },
    },
  ];
  const quickActions = [
    { title: "Review", href: "/flashcards", icon: BrainCircuit, value: `${stats.dueCards} due` },
    { title: "Track", href: "/course-track", icon: ListChecks, value: `${courseTrack.stats.chapters} chapters` },
    { title: "Plan", href: "/calendar", icon: CalendarDays, value: `${taskTotals.open} tasks` },
    { title: "Focus", href: "/pomodoro", icon: TimerReset, value: `${calendar.pomodoro.todayMinutes}m` },
    { title: "Notes", href: "/notes", icon: BookOpen, value: `${studyGuideCount} sets` },
  ];

  return (
    <AppShell
      title="Overview analytics."
      description="Progress, cards, focus sessions, tasks, and exam signals in one compact board."
      badge={data.dashboard.llm.connected ? `${activeProvider} ready · ${data.dashboard.llm.model}` : "Local mode"}
    >
      <section className="rounded-[1.65rem] border border-white/10 bg-[#050608] p-4 text-white shadow-[0_24px_80px_rgba(0,0,0,0.32)] lg:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-white/55">
              Dashboard
            </p>
            <h2 className="mt-1 text-2xl font-semibold">Activity board</h2>
          </div>
          <Link href="/settings" className="rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-xs font-bold text-white/70 transition hover:bg-white/[0.1]">
            Arrange tabs
          </Link>
        </div>

        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
          <ActivityRingsPanel
            readiness={readinessScore}
            rings={ringCards}
          />

          <div className="grid min-w-0 gap-4">
            <WeeklyActivityExplorer days={activityDays} sessions={calendar.pomodoro.sessions} />

            <section className="rounded-[1.35rem] border border-white/10 bg-white/[0.045] p-4 shadow-[0_18px_50px_rgba(0,0,0,0.18)]">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#7CFF6B]" />
                <h3 className="text-lg font-semibold">Weekly quest</h3>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-white/62">{calendar.weeklyQuest.title}</span>
                    <span className="font-bold text-white">
                      {percent(calendar.weeklyQuest.progress, calendar.weeklyQuest.target)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#7CFF6B]"
                      style={{ width: `${percent(calendar.weeklyQuest.progress, calendar.weeklyQuest.target)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[0.68rem] text-white/60">
                    {calendar.weeklyQuest.progress}/{calendar.weeklyQuest.target} reviews · {calendar.weeklyQuest.reward}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                    <p className="text-2xl font-semibold">{calendar.level}</p>
                    <p className="text-[0.68rem] text-white/60">Level</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                    <p className="text-2xl font-semibold">{compactNumber(calendar.experiencePoints)}</p>
                    <p className="text-[0.68rem] text-white/60">XP</p>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/52">Reviews</p>
                  <p className="mt-1 text-lg font-semibold">{calendar.weeklyQuest.progress}/{settings.weeklyReviewTarget}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/52">Focus today</p>
                  <p className="mt-1 text-lg font-semibold">{calendar.pomodoro.todayMinutes}/{settings.dailyFocusMinutes}m</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/52">Pomodoros</p>
                  <p className="mt-1 text-lg font-semibold">{calendar.pomodoro.weekSessions}/{settings.weeklyPomodoroTarget}</p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </section>

      <section className="rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Quick actions</h3>
          <ArrowRight className="h-4 w-4 text-[color:var(--muted)]" />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.title}
                href={action.href}
                className="flex items-center justify-between rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2.5 transition hover:border-[color:var(--accent)]"
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Icon className="h-4 w-4 text-[color:var(--accent)]" />
                  {action.title}
                </span>
                <span className="text-xs text-[color:var(--muted)]">{action.value}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
              Smart revision queue
            </p>
            <h3 className="mt-1 text-xl font-semibold">What to study next</h3>
          </div>
          <BrainCircuit className="h-5 w-5 text-[color:var(--accent)]" />
        </div>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {revisionQueue.length === 0 ? (
            <p className="col-span-full rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
              Nothing urgent right now. Add tasks, review cards, or track chapters to build a daily queue.
            </p>
          ) : null}
          {revisionQueue.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className={`rounded-xl border p-3 transition hover:border-[color:var(--accent)] ${queuePriorityClass(item.priority)}`}
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="line-clamp-1 text-sm font-semibold">{item.title}</p>
                <span className="shrink-0 rounded-full bg-white/45 px-2 py-1 text-[0.62rem] font-bold uppercase tracking-[0.12em] dark:bg-black/20">
                  {item.metric}
                </span>
              </div>
              <p className="line-clamp-2 text-xs leading-5 opacity-80">{item.detail}</p>
              <p className="mt-3 text-xs font-bold">{item.action} -</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[1fr_1fr_0.9fr]">
        <section className="min-w-0 rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                Course track
              </p>
              <h3 className="mt-1 text-xl font-semibold">Subject progress</h3>
            </div>
            <Link href="/course-track" className="text-xs font-bold text-[color:var(--accent)]">
              Edit
            </Link>
          </div>
          <div className="grid max-h-72 gap-3 overflow-y-auto pr-1">
            {subjectRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                Add subjects and chapters to start tracking your syllabus.
              </p>
            ) : null}
            {subjectRows.map((subject) => (
              <div key={subject.id} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{subject.name}</p>
                    <p className="text-[0.68rem] text-[color:var(--muted)]">{subject.chapters} chapters</p>
                  </div>
                  <span className="text-sm font-bold">{subject.percent}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                  <div className="h-full rounded-full bg-[color:var(--accent)]" style={{ width: `${subject.percent}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="min-w-0 rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                Chapter heatmap
              </p>
              <h3 className="mt-1 text-xl font-semibold">{courseCells.length} tracked chapters</h3>
            </div>
            <ListChecks className="h-5 w-5 text-[color:var(--accent)]" />
          </div>
          <div className="grid grid-cols-[repeat(12,minmax(0,1fr))] gap-1.5">
            {courseCells.length === 0 ? (
              <p className="col-span-full rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                This becomes a completion heatmap once chapters are added.
              </p>
            ) : null}
            {courseCells.slice(0, 96).map((cell) => (
              <span
                key={cell.id}
                title={`${cell.title}: ${cell.completion}%`}
                className={`aspect-square rounded-md border border-[color:var(--border-soft)] ${miniHeatClass(cell.completion)}`}
              />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <ProgressBar label="Lectures" value={courseTrack.stats.lecturePercent} />
            <ProgressBar label="Revisions" value={courseTrack.stats.revisionPercent} />
          </div>
        </section>

        <section className="min-w-0 rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                Task pressure
              </p>
              <h3 className="mt-1 text-xl font-semibold">{taskTotals.open} open tasks</h3>
            </div>
            <CheckCircle2 className="h-5 w-5 text-[color:var(--accent)]" />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
              <p className="text-2xl font-semibold">{taskTotals.done}</p>
              <p className="text-[0.68rem] text-[color:var(--muted)]">Done</p>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
              <p className="text-2xl font-semibold">{taskTotals.open}</p>
              <p className="text-[0.68rem] text-[color:var(--muted)]">Open</p>
            </div>
            <div className="rounded-xl border border-yellow-400/40 bg-yellow-400/15 p-3">
              <p className="text-2xl font-semibold">{taskTotals.important}</p>
              <p className="text-[0.68rem] text-[color:var(--muted)]">Priority</p>
            </div>
          </div>
          <div className="mt-4">
            <ProgressBar label="Completion" value={taskCompletion} />
          </div>
          <Link href="/calendar" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white">
            Open planner
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[1.1fr_0.9fr_0.9fr]">
        <section className="min-w-0 rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
                Exam signals
              </p>
              <h3 className="mt-1 text-xl font-semibold">Repeated topics</h3>
            </div>
            <Link href="/library" className="text-xs font-bold text-[color:var(--accent)]">
              Sources
            </Link>
          </div>
          <div className="grid gap-2">
            {topTopics.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                Add past papers or question banks to surface repeated topics.
              </p>
            ) : null}
            {topTopics.map((topic) => (
              <div key={topic.topic} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm font-semibold">{topic.topic}</p>
                  <span className="rounded-full bg-[color:var(--accent-soft)] px-2.5 py-1 text-[0.68rem] font-bold text-[color:var(--accent)]">
                    {topic.frequency}x
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                  <div className="h-full rounded-full bg-[color:var(--accent)]" style={{ width: `${Math.min(100, topic.frequency * 14)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="min-w-0 rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="mb-4 flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-[color:var(--accent)]" />
            <h3 className="text-xl font-semibold">Next cards</h3>
          </div>
          <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
            {dueCards.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                No cards are due right now.
              </p>
            ) : null}
            {dueCards.map((card) => (
              <Link key={card.id} href="/flashcards" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3 transition hover:border-[color:var(--accent)]">
                <p className="truncate text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[color:var(--muted)]">
                  {card.materialTitle}
                </p>
                <p className="mt-1 line-clamp-2 text-sm font-semibold">{card.prompt}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="grid min-w-0 gap-4">
          <section className="min-w-0 rounded-[1.35rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_18px_50px_var(--shadow-color)]">
            <div className="flex items-center gap-2">
              <Library className="h-5 w-5 text-[color:var(--accent)]" />
              <h3 className="text-xl font-semibold">Library</h3>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <p className="text-2xl font-semibold">{stats.textbooks}</p>
                <p className="text-[0.68rem] text-[color:var(--muted)]">Books</p>
              </div>
              <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <p className="text-2xl font-semibold">{examSources}</p>
                <p className="text-[0.68rem] text-[color:var(--muted)]">Exam files</p>
              </div>
              <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <p className="text-2xl font-semibold">{studyGuideCount}</p>
                <p className="text-[0.68rem] text-[color:var(--muted)]">Notes</p>
              </div>
            </div>
          </section>
          <GoogleReminderCard />
        </section>
      </section>
    </AppShell>
  );
}
