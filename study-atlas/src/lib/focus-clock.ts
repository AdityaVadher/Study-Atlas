export type FocusSession = {
  sessionId: string;
  completedAt: string;
  focusMinutes: number;
  breakMinutes: number;
  intention: string;
};

export type Clock = {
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

// A sleeping browser can miss many ticks. Only credit a block that actually started.
export function advance(clock: Clock, now: number, autoStart: boolean): Clock {
  if (clock.deadline === null || now < clock.deadline) return clock;
  if (clock.mode === "break") {
    const resume = autoStart && now - clock.deadline < 5000;
    return {
      ...clock,
      mode: "focus",
      secondsLeft: clock.focusMinutes * 60,
      deadline: resume ? now + clock.focusMinutes * 60000 : null,
      sessionId: resume ? crypto.randomUUID() : "",
    };
  }
  const { sessionId, focusMinutes, breakMinutes, intention, deadline } = clock;
  const completed = {
    sessionId,
    focusMinutes,
    breakMinutes,
    intention,
    completedAt: new Date(deadline).toISOString(),
  };
  const breakEnd = deadline + breakMinutes * 60000;
  const onBreak = now < breakEnd;
  return {
    ...clock,
    mode: onBreak ? "break" : "focus",
    secondsLeft: (onBreak ? breakMinutes : focusMinutes) * 60,
    deadline: onBreak ? breakEnd : null,
    sessionId: "",
    sessionsDone: clock.sessionsDone + 1,
    pending: [...clock.pending, completed],
  };
}
