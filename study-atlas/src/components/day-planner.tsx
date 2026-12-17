"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { selectFocusTask } from "./focus-sync";
import {
  Timer,
  ChevronDown,
  Star,
  Trash2,
  Pencil,
  Check,
  X,
  Plus,
} from "lucide-react";
import type { StudyDayRecord, StudyTaskRecord } from "@/lib/types";

type Day = StudyDayRecord & { openIds?: string[] };
export function DayPlanner({
  initialDraft = "",
  onDraft,
  heading,
  owner,
  date,
  days,
  sessions,
  today,
}: {
  initialDraft?: string;
  onDraft?: (value: string) => void;
  heading?: string;
  owner: string;
  date: string;
  days: Day[];
  sessions: import("@/lib/types").PomodoroSessionRecord[];
  today: string;
}) {
  const router = useRouter();
  const [text, setValue] = useState(initialDraft);
  function setText(value: string) {
    onDraft?.(value);
    setValue(value);
  }
  const [saving, setSaving] = useState(false);
  const [pending, transition] = useTransition();
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<{ key: string; value: string }>();
  const [remove, setRemove] = useState("");
  const [expanded, setExpanded] = useState(false);
  const busy = saving || pending;
  const past = date < today;
  const selected = days.find((day) => day.date === date);
  const rows = days
    .flatMap((day) =>
      day.tasks
        .filter((task) => !day.openIds || day.openIds.includes(task.id))
        .map((task) => ({
          day,
          task,
          carried: day.date !== date || Boolean(task.carriedFromDate),
        })),
    )
    .sort(
      (a, b) =>
        Number(a.task.completed) - Number(b.task.completed) ||
        Number(b.task.priority === "important") -
          Number(a.task.priority === "important"),
    );
  const carried = rows.filter((row) => row.carried);
  const scheduled = rows.filter((row) => !row.carried && !row.task.completed);
  const completed = rows.filter((row) => !row.carried && row.task.completed);

  useEffect(() => {
    const timer = setTimeout(
      () => router.refresh(),
      Math.max(
        1000,
        Date.parse(today + "T00:00:00+05:30") + 86401000 - Date.now(),
      ),
    );
    return () => clearTimeout(timer);
  }, [router, today]);
  async function save(
    day: Day | undefined,
    tasks: StudyTaskRecord[],
    adding = false,
  ) {
    if (busy) return;
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/study-days", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Study-Owner": owner },
        body: JSON.stringify({
          date: day?.date ?? date,
          expected: day?.updatedAt ?? null,
          tasks,
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.studyDay) {
        setError(
          res.status === 409
            ? result.error
            : "Could not save. Check your connection and try again.",
        );
        if (res.status === 409) transition(() => router.refresh());
        return;
      }
      if (adding) setText("");
      setRemove("");
      setEdit(undefined);
      transition(() => router.refresh());
    } catch {
      setError("Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }
  function renderTask({ day, task, carried }: (typeof rows)[number]) {
    const key = day.date + task.id;
    const change = (patch: Partial<StudyTaskRecord>) =>
      save(
        day,
        day.tasks.map((t) => (t.id === task.id ? { ...t, ...patch } : t)),
      );
    const minutes = sessions.reduce(
      (sum, s) =>
        sum +
        (s.task?.id === task.id && s.task.date === day.date
          ? s.focusMinutes
          : 0),
      0,
    );
    const important = task.priority === "important";
    if (edit?.key === key)
      return (
        <form
          key={key}
          className="edit-task"
          onSubmit={(event) => {
            event.preventDefault();
            if (edit.value.trim()) void change({ text: edit.value.trim() });
          }}
        >
          <input
            autoFocus
            aria-label="Edit task"
            maxLength={500}
            value={edit.value}
            onKeyDown={(event) => {
              if (event.key === "Escape") setEdit(undefined);
            }}
            onChange={(e) => setEdit({ key, value: e.target.value })}
          />
          <button aria-label="Save task" disabled={!edit.value.trim()}>
            <Check size={18} />
          </button>
          <button
            aria-label="Cancel edit"
            type="button"
            onClick={() => setEdit(undefined)}
          >
            <X size={18} />
          </button>
        </form>
      );
    return (
      <div
        key={key}
        className="task-row flex min-w-0 flex-wrap items-center gap-1"
      >
        <label className="flex items-center gap-2 min-w-[min(100%,8rem)] flex-1 min-h-11 cursor-pointer">
          <input
            type="checkbox"
            className="size-5 shrink-0"
            checked={task.completed}
            onChange={() => change({ completed: !task.completed })}
          />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span
              className={
                task.completed
                  ? "line-through opacity-60"
                  : important
                    ? "font-bold"
                    : ""
              }
            >
              {task.text}
            </span>
            {minutes > 0 && (
              <small className="block">
                {minutes} min focused on this task
              </small>
            )}
            {carried && (
              <small className="block">
                Carried from {task.carriedFromDate ?? day.date}
              </small>
            )}
          </span>
        </label>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end">
          {!task.completed && (
            <button
              disabled={busy}
              aria-label={"Focus on " + task.text}
              title={
                date === today ? "Focus on this task" : "Focus now on this task"
              }
              className="size-11 shrink-0 grid place-items-center"
              onClick={() => {
                if (
                  selectFocusTask(
                    owner,
                    { date: day.date, id: task.id },
                    task.text,
                  )
                )
                  router.push("/study/focus");
                else
                  setError(
                    "A session is already active. Open Focus to finish it first.",
                  );
              }}
            >
              <Timer size={18} />
            </button>
          )}
          <button
            aria-label={"Edit " + task.text}
            title="Edit task"
            className="task-secondary size-11 grid place-items-center"
            onClick={() => {
              setRemove("");
              setEdit({ key, value: task.text });
            }}
          >
            <Pencil size={15} />
          </button>
          <button
            title="Important"
            aria-label={"Prioritise " + task.text}
            aria-pressed={important}
            className="size-11 shrink-0 grid place-items-center"
            onClick={() =>
              change({ priority: important ? "normal" : "important" })
            }
          >
            <Star size={18} fill={important ? "currentColor" : "none"} />
          </button>
          {remove === key ? (
            <div className="flex gap-1">
              <button
                className="tool"
                onClick={() =>
                  save(
                    day,
                    day.tasks.filter((t) => t.id !== task.id),
                  )
                }
              >
                Delete
              </button>
              <button className="tool" onClick={() => setRemove("")}>
                Cancel
              </button>
            </div>
          ) : (
            <button
              className="size-11 shrink-0 grid place-items-center"
              title="Remove task"
              aria-label={"Remove " + task.text}
              onClick={() => setRemove(key)}
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </div>
    );
  }

  const addTask = (
    <form
      className="task-composer flex min-w-0 gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        void save(
          selected,
          [
            ...(selected?.tasks ?? []),
            {
              id: crypto.randomUUID(),
              text: text.trim(),
              priority: "normal",
              completed: false,
              carriedFromDate: null,
            },
          ],
          true,
        );
      }}
    >
      <Plus aria-hidden size={17} />
      <input
        aria-label="Study task"
        maxLength={500}
        className="w-0 min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--panel)] px-3"
        placeholder="Add a study task"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button
        className={past ? "tool" : "action"}
        disabled={!text.trim() || (selected?.tasks.length ?? 0) >= 80}
      >
        Add task
      </button>
    </form>
  );

  return (
    <section className="task-plan grid min-w-0 gap-3">
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <h2 className="font-semibold">
          {heading ??
            (date === today
              ? "Today’s plan"
              : past
                ? "Task history"
                : "Study plan")}
        </h2>
        <small role="status">
          {busy
            ? "Saving…"
            : rows.length
              ? rows.some((r) => !r.task.completed)
                ? rows.filter((r) => !r.task.completed).length + " open"
                : date === today
                  ? "Plan done for today"
                  : "All done"
              : "No tasks"}
        </small>
      </div>
      <fieldset disabled={busy} className="grid min-w-0 gap-2">
        {date !== today && rows.some(({ task }) => !task.completed) && (
          <p className="subtle text-sm">
            Focus time counts on the day the session ends.
          </p>
        )}
        {scheduled.map(renderTask)}
        {carried.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={expanded}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-[var(--accent-soft)] px-3 text-sm font-semibold"
              onClick={() => {
                setExpanded(!expanded);
                setRemove("");
              }}
            >
              Carried over ({carried.length})
              <ChevronDown
                size={18}
                aria-hidden="true"
                className={expanded ? "rotate-180" : ""}
              />
            </button>
            {expanded && carried.map(renderTask)}
          </>
        )}
        {addTask}
        {completed.length > 0 && (
          <details className="completed-tasks">
            <summary>Completed ({completed.length})</summary>
            {completed.map(renderTask)}
          </details>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
