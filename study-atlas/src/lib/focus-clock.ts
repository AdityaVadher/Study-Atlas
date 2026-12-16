export type TaskRef = { id: string; date: string };
export type FocusSession = {
  task?: TaskRef;
  sessionId: string;
  completedAt: string;
  focusMinutes: number;
  breakMinutes: number;
  intention: string;
};

export type Clock = {
  task?: TaskRef;
  result?: FocusSession;
  next?: { focusMinutes: number; breakMinutes: number };
  ending?: boolean;
  focusMinutes: number;
  breakMinutes: number;
  intention: string;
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
    task: undefined,
    intention: "",
  };
}

export function finish(clock: Clock, now: number): Clock {
  if (clock.mode !== "focus" || !clock.sessionId) return clock;
  const focusMinutes =
    clock.focusMinutes - Math.ceil(remaining(clock, now) / 60);
  if (!focusMinutes) return reset(clock);
  const { sessionId, breakMinutes, intention, task } = clock;
  const result = {
    sessionId,
    breakMinutes,
    intention,
    task,
    focusMinutes,
    completedAt: new Date(now).toISOString(),
  };
  return {
    ...clock,
    result,
    ending: false,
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
  if (clock.mode === "break")
    return clock.deadline === null ? "Break paused" : "On a break";
  if (clock.deadline !== null) return "Focusing";
  return clock.sessionId ? "Paused" : "Ready";
}
