export type TaskRef = { id: string; date: string };
export type FocusSession = {
  task?: TaskRef;
  sessionId: string;
  completedAt: string;
  focusMinutes: number;
  breakMinutes: number;
  intention: string;
  /** Paper chosen in Focus when the block started; absent for All subjects. */
  subject?: string;
};

export type Clock = {
  task?: TaskRef;
  result?: FocusSession;
  next?: { focusMinutes: number; breakMinutes: number };
  ending?: boolean;
  // Only running sessions have a deadline to restore after confirmation.
  resumeInMs?: number;
  focusMinutes: number;
  breakMinutes: number;
  intention: string;
  /** Current subject filter, set only by an explicit choice in Focus. */
  paperSubject?: string;
  mode: "focus" | "break";
  secondsLeft: number;
  deadline: number | null;
  sessionId: string;
  sessionsDone: number;
  pending: FocusSession[];
};

export const initialClock: Clock = {
  focusMinutes: 25,
  breakMinutes: 5,
  intention: "",
  mode: "focus",
  secondsLeft: 1500,
  deadline: null,
  sessionId: "",
  sessionsDone: 0,
  pending: [],
};

export function remaining(clock: Clock, now: number) {
  return clock.deadline === null
    ? clock.secondsLeft
    : Math.max(0, Math.ceil((clock.deadline - now) / 1000));
}

export function reset(clock: Clock): Clock {
  const duration = clock.next ?? clock;
  return {
    ...clock,
    focusMinutes: duration.focusMinutes,
    breakMinutes: duration.breakMinutes,
    secondsLeft: duration.focusMinutes * 60,
    mode: "focus",
    deadline: null,
    sessionId: "",
    next: undefined,
    result: undefined,
    ending: false,
    resumeInMs: undefined,
    task: undefined,
    intention: "",
    paperSubject: undefined,
  };
}

export function confirmEnd(clock: Clock, now: number): Clock {
  if (clock.ending || !clock.sessionId || clock.mode !== "focus") return clock;
  if (clock.deadline !== null && clock.deadline <= now) return advance(clock, now);
  return {
    ...clock,
    ending: true,
    resumeInMs: clock.deadline === null ? undefined : clock.deadline - now,
    deadline: null,
    secondsLeft: remaining(clock, now),
  };
}

export function cancelEnd(clock: Clock, now: number): Clock {
  if (!clock.ending) return clock;
  return {
    ...clock,
    ending: false,
    deadline: clock.resumeInMs === undefined ? null : now + clock.resumeInMs,
    resumeInMs: undefined,
  };
}

export function finish(clock: Clock, now: number): Clock {
  if (clock.mode !== "focus" || !clock.sessionId) return clock;
  const focusMinutes =
    clock.focusMinutes - Math.ceil(remaining(clock, now) / 60);
  if (!focusMinutes) return reset(clock);
  const { sessionId, breakMinutes, intention, task, paperSubject } = clock;
  const result = {
    sessionId,
    breakMinutes,
    intention,
    task,
    subject: paperSubject,
    focusMinutes,
    completedAt: new Date(now).toISOString(),
  };
  return {
    ...clock,
    result,
    ending: false,
    resumeInMs: undefined,
    secondsLeft: 0,
    sessionId: "",
    deadline: null,
    sessionsDone: clock.sessionsDone + 1,
    pending: [...clock.pending, result],
  };
}

// A late wake-up credits only the block that actually ran.
export function advance(clock: Clock, now: number): Clock {
  if (clock.deadline === null || now < clock.deadline) return clock;
  return clock.mode === "break" ? reset(clock) : finish(clock, clock.deadline);
}

export function stateLabel(clock: Clock) {
  if (clock.result) return "Session ended";
  if (clock.ending) return "Confirm end";
  if (clock.mode === "break")
    return clock.deadline === null ? "Break paused" : "On a break";
  if (clock.deadline !== null) return "Focusing";
  return clock.sessionId ? "Paused" : "Ready";
}
