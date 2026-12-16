"use client";

import { Maximize2, Pause, Play, RotateCcw, SkipForward, Target, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useFocusClock } from "./focus-sync";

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

export function PomodoroTimer({ owner, subject, subjects=[] }: { subjects?: string[]; owner: string; subject?: string | null }) {
  const { clock, secondsLeft, status, retry, sync, change, toggle } = useFocusClock(owner);
  const { mode, focusMinutes, breakMinutes, intention, sessionsDone } = clock;
  const isRunning = clock.deadline !== null;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [customFocus, setCustomFocus] = useState<string>();
  const [customBreak, setCustomBreak] = useState<string>();
  const total = (mode === "focus" ? focusMinutes : breakMinutes) * 60;
  const progress = Math.max(0, Math.round(((total - secondsLeft) / total) * 100));
  const displayTime = formatTime(secondsLeft);

  useEffect(() => {
    document.title = `${displayTime} · ${modeLabel(mode)} · Study Atlas`;

    return () => {
      document.title = "Study Atlas";
    };
  }, [displayTime, mode]);

  function applyPreset(preset: { focus: number; break: number }) {
    change({ focusMinutes: preset.focus, breakMinutes: preset.break, mode: "focus",
      secondsLeft: preset.focus * 60, deadline: null, sessionId: "" });
    setCustomFocus(undefined);
    setCustomBreak(undefined);
  }

  function applyCustomSettings() {
    applyPreset({
      focus: Math.min(240, Math.max(1, Math.round(Number(customFocus ?? focusMinutes) || 25))),
      break: Math.min(120, Math.max(1, Math.round(Number(customBreak ?? breakMinutes) || 5))),
    });
  }

  function resetTimer() {
    change({ deadline: null, secondsLeft: total, sessionId: "" });
  }

  function skipMode() {
    change({ mode: mode === "focus" ? "break" : "focus", deadline: null, sessionId: "",
      secondsLeft: (mode === "focus" ? breakMinutes : focusMinutes) * 60 });
  }

  const syncStatus = status && (
    <div role="status" className="text-center text-sm py-2">
      {status}
      {retry && <button className="tool ml-2" onClick={sync}>Retry now</button>}
    </div>
  );

  const cleanClock = (
    <div className="focus-clock">{displayTime}</div>
  );

  return (
    <>
      <section className="focus-layout">
        <div className="surface focus-main">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-xl font-semibold">{modeLabel(mode)} timer</h1>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="tool"
            >
              <Maximize2 className="h-4 w-4" />
              Full focus
            </button>
          </div>

          <div className="grid justify-items-center gap-4 py-6">
            {cleanClock}
            <progress className="w-full max-w-sm" aria-label="Session progress" value={progress} max={100}/>
            {syncStatus}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={toggle}
              className="action min-w-28"
            >
              {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isRunning ? "Pause" : "Start"}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="tool"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
            <button
              type="button"
              onClick={skipMode}
              className="tool"
            >
              <SkipForward className="h-4 w-4" />
              Skip
            </button>
          </div>
          <p className="subtle mt-5 text-center">{sessionsDone} {sessionsDone === 1 ? "session" : "sessions"} completed</p>
        </div>
        <aside className="grid min-w-0 content-start gap-4">
          <section className="surface">
            <div className="flex items-center gap-3">
              <Target className="h-5 w-5 text-[color:var(--accent)]" />
              <h2>Study task</h2>
            </div>
            {subjects.length>0 && <select aria-label="Focus subject" className="tool mt-3 w-full min-w-0" disabled={isRunning}
              value={subjects.includes(intention)?intention:""} onChange={e=>change({intention:e.target.value})}>
              <option value="">Custom intention</option>
              {subjects.map(name=><option key={name}>{name}</option>)}
            </select>}
            {!isRunning && subject && intention !== subject && (
              <button className="tool mt-3 max-w-full text-left break-words" type="button"
                onClick={() => change({ intention: subject })}>
                <span className="min-w-0 [overflow-wrap:anywhere]">Use today’s subject · {subject}</span>
              </button>
            )}
            <textarea
              maxLength={500}
              value={intention}
              onChange={(event) => change({ intention: event.target.value })}
              rows={2}
              aria-label="Study task"
              placeholder="e.g. Revise audit evidence"
              className="mt-4 w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6 outline-none focus:border-[color:var(--accent)]"
            />
          </section>

          <section className="surface">
            <h2>Focus and break minutes</h2>
            <div className="cycle-presets">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  aria-pressed={focusMinutes === preset.focus && breakMinutes === preset.break}
                  disabled={isRunning}
                >
                  <span className="font-semibold">{preset.label}</span>
                  <span className="text-[color:var(--muted)]">
                    {preset.focus}/{preset.break}
                  </span>
                </button>
              ))}
            </div>

            <details className="mt-3 text-sm">
              <summary className="py-3 font-semibold">Custom duration</summary>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted)]">
                  Focus
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={customFocus ?? focusMinutes}
                    onChange={(event) => setCustomFocus(event.target.value)}
                    className="min-h-11 min-w-0 w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2 text-base font-semibold tracking-normal text-[color:var(--foreground)] outline-none focus:border-[color:var(--accent)]"
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted)]">
                  Break
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={customBreak ?? breakMinutes}
                    onChange={(event) => setCustomBreak(event.target.value)}
                    className="min-h-11 min-w-0 w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2 text-base font-semibold tracking-normal text-[color:var(--foreground)] outline-none focus:border-[color:var(--accent)]"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={isRunning}
                onClick={applyCustomSettings}
                className="mt-3 w-full rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--background)]"
              >
                {isRunning ? "Pause to change duration" : "Apply duration"}
              </button>
            </details>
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
                <p className="mb-8 line-clamp-2 break-all text-xs font-bold uppercase tracking-[0.6em] text-white/35">
                  {modeLabel(mode)}
                  {intention ? ` · ${intention}` : ""}
                </p>
                <div className="font-mono text-[clamp(4rem,23vw,22rem)] font-black leading-[0.82] tracking-[-0.14em] text-white">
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
                onClick={toggle}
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
              {syncStatus}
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
