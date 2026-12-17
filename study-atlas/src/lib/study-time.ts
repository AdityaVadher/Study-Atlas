import { allPaperKeys, allStudySubjects, explicitStudySubject, studySubjectOptions } from "./study-subjects.ts";
import type { StudySubject } from "./study-subjects.ts";

/**
 * Pure helpers for study time per paper. No server-only imports so tests can load them.
 * Focus sessions store a subject key when one was chosen; older sessions are matched by title.
 */

export type TimedSession = {
  subject?: string | null;
  intention?: string | null;
  focusMinutes: number;
  completedAt: string;
};

export type SubjectTime = { totalMinutes: number; weekMinutes: number };

const istOffset = 330 * 60000;
const paperOptions = studySubjectOptions(allPaperKeys);

/** The subject key to store with a finished session, or null when it belongs to no paper. */
export function resolveFocusSubject(
  input: { selected?: string | null; intention?: string | null; hasTask?: boolean },
  options: StudySubject[] = paperOptions,
): string | null {
  // A task that names its paper wins over the switcher, which may have been left on another paper.
  if (input.hasTask && input.intention) {
    const fromTask = explicitStudySubject(input.intention, options);
    if (fromTask) return fromTask;
  }
  const selected = input.selected?.trim().toLowerCase();
  return selected && selected !== allStudySubjects ? selected : null;
}

/** Stored subject first, then a paper named in the session title, else null. */
export function sessionSubject(session: Pick<TimedSession, "subject" | "intention">, options: StudySubject[]): string | null {
  const stored = session.subject?.trim();
  if (stored && stored !== allStudySubjects) return stored;
  return (session.intention && explicitStudySubject(session.intention, options)) || null;
}

/** Start of the current IST week (Monday 00:00 India time) as an instant. */
export function istWeekStart(now: Date) {
  const shifted = new Date(now.getTime() + istOffset);
  const sinceMonday = (shifted.getUTCDay() + 6) % 7;
  shifted.setUTCHours(0, 0, 0, 0);
  shifted.setUTCDate(shifted.getUTCDate() - sinceMonday);
  return new Date(shifted.getTime() - istOffset);
}

/** Total and this-week focus minutes by paper key. Unmatched sessions are not counted. */
export function aggregateStudyTime(sessions: TimedSession[], options: StudySubject[], weekStart: Date) {
  const byPaper = new Map<string, SubjectTime>();
  let totalMinutes = 0;
  let weekMinutes = 0;
  for (const session of sessions) {
    const key = sessionSubject(session, options);
    if (!key) continue;
    const entry = byPaper.get(key) ?? { totalMinutes: 0, weekMinutes: 0 };
    const inWeek = Date.parse(session.completedAt) >= weekStart.getTime();
    entry.totalMinutes += session.focusMinutes;
    totalMinutes += session.focusMinutes;
    if (inWeek) {
      entry.weekMinutes += session.focusMinutes;
      weekMinutes += session.focusMinutes;
    }
    byPaper.set(key, entry);
  }
  return { byPaper, totalMinutes, weekMinutes };
}

/** Options to match a student's Course Track papers plus the six CA Final papers. */
export function trackSubjectOptions(names: string[]) {
  return studySubjectOptions([...allPaperKeys, ...names]);
}

/** "45m", "2h", "2h 5m". */
export function formatStudied(minutes: number) {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (!hours) return rest + "m";
  return rest ? hours + "h " + rest + "m" : hours + "h";
}
