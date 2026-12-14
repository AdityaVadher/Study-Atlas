"use client";

import { Maximize2, Pause, Play, RotateCcw, SkipForward, Target, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type TimerMode = "focus" | "break";

const presets = [
  { label: "Classic", focus: 25, break: 5 },
  { label: "Deep Work", focus: 50, break: 10 },
  { label: "Exam Sprint", focus: 90, break: 15 },
] as const;

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function modeLabel(mode: TimerMode) {
  return mode === "focus" ? "Focus" : "Break";
}

export function PomodoroTimer() {
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [mode, setMode] = useState<TimerMode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionsDone, setSessionsDone] = useState(0);
  const [intention, setIntention] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [customFocus, setCustomFocus] = useState("25");
  const [customBreak, setCustomBreak] = useState("5");
  const timerRef = useRef({
    breakMinutes: 5,
    focusMinutes: 25,
    intention: "",
    mode: "focus" as TimerMode,
    secondsLeft: 25 * 60,
  });
  const progress = useMemo(() => {
    const total = (mode === "focus" ? focusMinutes : breakMinutes) * 60;
    return total ? Math.round(((total - secondsLeft) / total) * 100) : 0;
  }, [breakMinutes, focusMinutes, mode, secondsLeft]);
  const displayTime = formatTime(secondsLeft);

  function updateSeconds(nextSeconds: number) {
    timerRef.current.secondsLeft = nextSeconds;
    setSecondsLeft(nextSeconds);
  }

  function logCompletedFocusSession() {
    const snapshot = timerRef.current;

    void fetch("/api/pomodoro-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intention: snapshot.intention,
        focusMinutes: snapshot.focusMinutes,
        breakMinutes: snapshot.breakMinutes,
      }),
    }).catch(() => {
      // The timer should keep working even if local session logging fails.
    });
  }

  useEffect(() => {
    timerRef.current = {
      breakMinutes,
      focusMinutes,
      intention,
      mode,
      secondsLeft,
    };
  }, [breakMinutes, focusMinutes, intention, mode, secondsLeft]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const interval = window.setInterval(() => {
      const snapshot = timerRef.current;

      if (snapshot.secondsLeft > 1) {
        updateSeconds(snapshot.secondsLeft - 1);
        return;
      }

      if (snapshot.mode === "focus") {
        setSessionsDone((done) => done + 1);
        logCompletedFocusSession();
        timerRef.current.mode = "break";
        setMode("break");
        updateSeconds(snapshot.breakMinutes * 60);
        return;
      }

      timerRef.current.mode = "focus";
      setMode("focus");
      updateSeconds(snapshot.focusMinutes * 60);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    document.title = `${displayTime} · ${modeLabel(mode)} · Study Atlas`;

    return () => {
      document.title = "Study Atlas";
    };
  }, [displayTime, mode]);

  function applyPreset(preset: (typeof presets)[number]) {
    setFocusMinutes(preset.focus);
    setBreakMinutes(preset.break);
    setCustomFocus(String(preset.focus));
    setCustomBreak(String(preset.break));
    setMode("focus");
    updateSeconds(preset.focus * 60);
    setIsRunning(false);
  }

  function applyCustomSettings() {
    const nextFocus = Math.min(240, Math.max(1, Math.round(Number(customFocus) || 25)));
    const nextBreak = Math.min(120, Math.max(1, Math.round(Number(customBreak) || 5)));

    setFocusMinutes(nextFocus);
    setBreakMinutes(nextBreak);
    setCustomFocus(String(nextFocus));
    setCustomBreak(String(nextBreak));
    setMode("focus");
    updateSeconds(nextFocus * 60);
    setIsRunning(false);
  }

  function resetTimer() {
    setIsRunning(false);
    updateSeconds((mode === "focus" ? focusMinutes : breakMinutes) * 60);
  }

  function skipMode() {
    const nextMode = mode === "focus" ? "break" : "focus";
    setMode(nextMode);
    updateSeconds((nextMode === "focus" ? focusMinutes : breakMinutes) * 60);
    setIsRunning(false);
  }

  const cleanClock = (
    <div className="text-center font-mono text-[clamp(4.8rem,13vw,11rem)] font-black leading-none tracking-[-0.12em] text-[color:var(--foreground)]">
      {displayTime}
    </div>
  );

  return (
    <>
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <div className="overflow-hidden rounded-[2rem] border border-[color:var(--border-soft)] bg-[radial-gradient(circle_at_top_left,var(--accent-soft),transparent_36%),linear-gradient(180deg,var(--panel-strong),var(--panel))] p-7 shadow-[0_24px_70px_var(--shadow-color)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-[color:var(--muted)]">
                {modeLabel(mode)} timer
              </p>
              <h2 className="mt-2 text-3xl font-semibold">
                {mode === "focus" ? "Protect the next block." : "Recover, then return."}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm font-semibold"
            >
              <Maximize2 className="h-4 w-4" />
              Full focus
            </button>
          </div>

          <div className="my-12 rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-10 shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
            {cleanClock}
            <p className="mt-5 text-center text-xs font-bold uppercase tracking-[0.28em] text-[color:var(--muted)]">
              {mode === "focus" ? "No distractions. One block." : "Break timer. Reset your head."}
            </p>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-[color:var(--panel)]">
            <div
              className="h-full rounded-full bg-[color:var(--accent)] transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setIsRunning((running) => !running)}
              className="inline-flex items-center gap-2 rounded-full bg-[color:var(--accent)] px-6 py-3 text-sm font-semibold text-white"
            >
              {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isRunning ? "Pause" : "Start"}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
            <button
              type="button"
              onClick={skipMode}
              className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold"
            >
              <SkipForward className="h-4 w-4" />
              Skip
            </button>
          </div>
        </div>

        <aside className="grid content-start gap-5">
          <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_16px_45px_var(--shadow-color)]">
            <div className="flex items-center gap-3">
              <Target className="h-5 w-5 text-[color:var(--accent)]" />
              <h3 className="text-xl font-semibold">Session intention</h3>
            </div>
            <textarea
              value={intention}
              onChange={(event) => setIntention(event.target.value)}
              rows={4}
              placeholder="What exactly are you studying in this block?"
              className="mt-4 w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6 outline-none focus:border-[color:var(--accent)]"
            />
          </section>

          <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5 shadow-[0_16px_45px_var(--shadow-color)]">
            <h3 className="text-xl font-semibold">Presets</h3>
            <div className="mt-4 grid gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="flex items-center justify-between rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-left text-sm transition hover:border-[color:var(--accent)]"
                >
                  <span className="font-semibold">{preset.label}</span>
                  <span className="text-[color:var(--muted)]">
                    {preset.focus}/{preset.break}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Custom settings</p>
                  <p className="mt-1 text-xs text-[color:var(--muted)]">
                    Build your own study/break cycle.
                  </p>
                </div>
                <span className="rounded-full bg-[color:var(--accent-soft)] px-3 py-1 text-xs font-bold text-[color:var(--accent)]">
                  {focusMinutes}/{breakMinutes}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted)]">
                  Focus
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={customFocus}
                    onChange={(event) => setCustomFocus(event.target.value)}
                    className="min-h-11 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2 text-base font-semibold tracking-normal text-[color:var(--foreground)] outline-none focus:border-[color:var(--accent)]"
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted)]">
                  Break
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={customBreak}
                    onChange={(event) => setCustomBreak(event.target.value)}
                    className="min-h-11 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2 text-base font-semibold tracking-normal text-[color:var(--foreground)] outline-none focus:border-[color:var(--accent)]"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={applyCustomSettings}
                className="mt-3 w-full rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white"
              >
                Apply custom timer
              </button>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_16px_45px_var(--shadow-color)]">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                Sessions
              </p>
              <p className="mt-2 text-3xl font-semibold">{sessionsDone}</p>
            </div>
            <div className="rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_16px_45px_var(--shadow-color)]">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                Cycle
              </p>
              <p className="mt-2 text-3xl font-semibold">{modeLabel(mode)}</p>
            </div>
          </section>
        </aside>
      </section>

      {isFullscreen ? (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black text-white">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(122,167,255,0.16),transparent_34%),radial-gradient(circle_at_20%_80%,rgba(255,255,255,0.06),transparent_24%)]" />
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="absolute right-6 top-6 z-10 rounded-full border border-white/15 bg-white/10 p-4 text-white backdrop-blur transition hover:bg-white/20"
            aria-label="Exit full focus"
          >
            <X className="h-6 w-6" />
          </button>

          <div className="relative grid min-h-screen grid-rows-[1fr_auto] px-6 py-8">
            <div className="grid place-items-center text-center">
              <div className="w-full">
                <p className="mb-8 text-xs font-bold uppercase tracking-[0.6em] text-white/35">
                  {modeLabel(mode)}
                  {intention ? ` · ${intention}` : ""}
                </p>
                <div className="font-mono text-[clamp(6.5rem,24vw,22rem)] font-black leading-[0.82] tracking-[-0.14em] text-white">
                  {displayTime}
                </div>
                <div className="mx-auto mt-10 h-1.5 max-w-4xl overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-white transition-[width]"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-6 text-sm font-semibold uppercase tracking-[0.38em] text-white/35">
                  {mode === "focus" ? "Stay with one thing" : "Breathe, reset, return"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pb-4">
              <button
                type="button"
                onClick={() => setIsRunning((running) => !running)}
                className="rounded-full bg-white px-9 py-4 text-sm font-bold text-black transition hover:bg-white/90"
              >
                {isRunning ? "Pause" : "Start"}
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className="rounded-full border border-white/15 bg-white/5 px-9 py-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={skipMode}
                className="rounded-full border border-white/15 bg-white/5 px-9 py-4 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Skip
              </button>
              <p className="basis-full text-center text-xs font-bold uppercase tracking-[0.24em] text-white/25">
                Session {sessionsDone} · {progress}% complete
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
