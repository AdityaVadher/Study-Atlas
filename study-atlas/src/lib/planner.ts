import type { StudyDayRecord, PomodoroSessionRecord } from "./types";

export function plannerDays(
  days: StudyDayRecord[],
  date: string,
  today: string,
): (StudyDayRecord & { openIds?: string[] })[] {
  const selected = days.find((day) => day.date === date);
  const current = selected ? [selected] : [];
  if (date !== today) return current;
  // Legacy saves wrote a copy on the next day, with a new ID. Prefer the
  // latest link in that chain, including when that copy is already complete.
  const copied = new Set(
    days.flatMap((day) =>
      day.tasks.flatMap((task) =>
        task.carriedFromDate ? [task.carriedFromDate + "\n" + task.text] : [],
      ),
    ),
  );
  return [
    ...current,
    ...days
      .filter((day) => day.date < today)
      .map((day) => ({
        ...day,
        // Keep the original list for writes, including hidden tasks.
        openIds: day.tasks
          .filter(
            (task) =>
              !task.completed && !copied.has(day.date + "\n" + task.text),
          )
          .map((task) => task.id),
      }))
      .filter((day) => day.openIds.length),
  ];
}

export function subjectTimeRows(
  subjects: string[],
  sessions: PomodoroSessionRecord[],
) {
  const names = [...subjects].sort((a, b) => b.length - a.length);
  const rows = new Map(subjects.map((name) => [name, 0]));
  for (const session of sessions) {
    const intention = session.intention?.trim().toLowerCase() ?? "";
    const match =
      names.find((name) => name.toLowerCase() === intention) ??
      names.find((name) =>
        new RegExp(
          "(?:^|[^\\p{L}\\p{N}])" +
            name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
            "(?=$|[^\\p{L}\\p{N}])",
          "iu",
        ).test(intention),
      );
    const key = match ?? "Unassigned";
    rows.set(key, (rows.get(key) ?? 0) + session.focusMinutes);
  }
  return [...rows]
    .map(([name, minutes]) => ({ name, minutes }))
    .sort((a, b) => b.minutes - a.minutes);
}
