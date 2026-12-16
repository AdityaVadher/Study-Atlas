"use client";

import "./folio-session.css";
import Link from "next/link";
import type { NoteResume } from "@/lib/notes-resume";
import { ArrowRight, BookOpen, Maximize2, Pause, Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { reset, stateLabel, type TaskRef } from "@/lib/focus-clock";
import { useFocusClock } from "./focus-sync";
import { ReviewSubjects } from "./review-subjects";
import { allStudySubjects, explicitStudySubject, noteSubjectHref, studySubjectKey, studySubjectOptions } from "@/lib/study-subjects";

const presets = [
  { label: "Classic", focusMinutes: 25, breakMinutes: 5 },
  { label: "Deep Work", focusMinutes: 50, breakMinutes: 10 },
  { label: "Exam Sprint", focusMinutes: 90, breakMinutes: 15 },
];

export function PomodoroTimer({
  owner,
  tasks,
  subject,
  subjects = [],
  recent,
}: {
  tasks: (TaskRef & { text: string })[];
  subjects?: string[];
  recent?: NoteResume | null;
  owner: string;
  subject?: string | null;
}) {
  const { clock, secondsLeft, status, retry, sync, change, toggle, requestEnd, cancel, end } =
    useFocusClock(owner);
  const { mode, focusMinutes, breakMinutes, intention, result, task, ending } =
    clock;
  const running = clock.deadline !== null;
  const active = running || !!clock.sessionId || mode === "break";
  const [full, setFull] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const endButton = useRef<HTMLButtonElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [expandedName, setExpandedName] = useState("");
  const [custom, setCustom] = useState(false);
  const [mark, setMark] = useState("");
  const focusDrafts = useRef(new Map<string, { intention: string; task?: TaskRef }>());
  const router = useRouter();
  const selected = clock.next ?? clock;
  const time =
    String(Math.floor(secondsLeft / 60)).padStart(2, "0") +
    ":" +
    String(secondsLeft % 60).padStart(2, "0");
  const subjectOptions = owner === "guest" ? [] : studySubjectOptions(subjects, subject ? [subject] : []);
  const selectedPaper = subjectOptions.find(item => item.key === clock.paperSubject);
  const scope = selectedPaper?.key ?? allStudySubjects;
  const scopeLocked = active || Boolean(result) || Boolean(ending);
  const shownTasks = selectedPaper ? tasks.filter(item => explicitStudySubject(item.text, subjectOptions) === scope) : tasks;
  const shownRecent = !selectedPaper || (recent?.subject ? studySubjectKey(recent.subject)
    : explicitStudySubject(recent?.title ?? "", subjectOptions)) === scope ? recent : null;
  const name = intention || selectedPaper?.name || "Untitled session";
  const label = stateLabel(clock);
  const minutes = focusMinutes - Math.ceil(secondsLeft / 60);
  const elapsedSeconds = (focusMinutes * 60 - secondsLeft) % 60;
  const saving =
    result && clock.pending.some((s) => s.sessionId === result.sessionId);
  useEffect(() => {
    document.title =
      (result ? "Session ended" : time + " · " + label) + " · Study Atlas";
    return () => {
      document.title = "Study Atlas";
    };
  }, [time, label, result]);
  useEffect(() => {
    if (!ending) return;
    cancelButton.current?.focus();
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        cancelButton.current?.click();
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [ending, full]);

  function switchSubject(next: string) {
    if (scopeLocked || scope === next) return;
    focusDrafts.current.set(scope, { intention, task });
    const nextName = subjectOptions.find(item => item.key === next)?.name ?? "";
    change({ ...(focusDrafts.current.get(next) ?? { intention: nextName, task: undefined }),
      paperSubject: next === allStudySubjects ? undefined : next });
    setChoosing(false);
    setExpandedName("");
  }
  function duration(focusMinutes: number, breakMinutes: number) {
    change(
      active
        ? { next: { focusMinutes, breakMinutes } }
        : { focusMinutes, breakMinutes, secondsLeft: focusMinutes * 60 },
    );
    setCustom(false);
  }
  function choose(intention: string, task?: TaskRef) {
    change({ intention, task });
    setChoosing(false);
  }
  async function complete() {
    setMark("Saving…");
    try {
      const response = await fetch("/api/study-days", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Study-Owner": owner },
        body: JSON.stringify({ completeTask: task }),
      });
      if (!response.ok) throw Error();
      setMark("Task done");
      router.refresh();
    } catch {
      setMark("Could not update task. Try again.");
    }
  }
  const session = (
    <div className="focus-session min-w-0 [overflow-wrap:anywhere]">
      <div className="max-w-full">
        <h1 className={name.length > 60 && expandedName !== name ? "line-clamp-3" : ""}>
          {name}
        </h1>
        {name.length > 60 && (
          <button
            aria-expanded={expandedName === name}
            className="text-sm underline underline-offset-4"
            onClick={() => setExpandedName(expandedName === name ? "" : name)}
          >
            {expandedName === name ? "Show less" : "Show full title"}
          </button>
        )}
      </div>
      {result ? (
        <>
          <p role="status" className="text-xl">
            {result.focusMinutes}{" "}
            {result.focusMinutes === 1 ? "minute" : "minutes"}{" "}
            {owner === "guest" || saving ? "focused" : "logged"}
            {intention && !saving && owner !== "guest" ? " to " + name : ""}
          </p>
          <button
            className="action"
            onClick={() => {
              setMark("");
              change({
                result: undefined,
                mode: "break",
                deadline: Date.now() + breakMinutes * 60000,
                secondsLeft: breakMinutes * 60,
              });
            }}
          >
            Take a {breakMinutes}-minute break
          </button>
          {task && (
            <button
              disabled={mark === "Saving…" || mark === "Task done"}
              onClick={complete}
            >
              {mark || "Mark task done"}
            </button>
          )}
          <button
            onClick={() => {
              change(reset(clock));
              setMark("");
              dialog.current?.close();
              router.push(task ? "/calendar?day=" + task.date : "/calendar");
            }}
          >
            Back to my plan
          </button>
          <button
            onClick={() => {
              change(reset(clock));
              setMark("");
            }}
          >
            New session
          </button>
        </>
      ) : (
        <>
          {!active ? (
            <button
              className="text-sm underline underline-offset-4"
              aria-expanded={choosing}
              onClick={() => setChoosing(!choosing)}
            >
              {choosing
                ? "Close task picker"
                : intention
                  ? "Change task"
                  : "Choose a task"}
            </button>
          ) : (
            <p
              role="status"
              className="grid min-h-11 place-items-center font-medium"
            >
              {label}
            </p>
          )}
          {!active && choosing && (
            <div className="grid gap-2 w-full max-w-sm">
              <div className="grid max-h-40 overflow-y-auto">
                {shownTasks.map((t) => (
                  <button
                    key={t.date + t.id}
                    className="min-w-0 text-left border-b border-current/15 [overflow-wrap:anywhere]"
                    onClick={() => choose(t.text, { id: t.id, date: t.date })}
                  >
                    {t.text} · {t.date}
                  </button>
                ))}
                {selectedPaper && !shownTasks.length && (
                  <p className="text-sm">No matching tasks. Name a session for this subject below.</p>
                )}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  choose(
                    String(new FormData(e.currentTarget).get("title")).trim(),
                  );
                }}
              >
                <input
                  name="title"
                  maxLength={500}
                  aria-label="Session name"
                  placeholder="Session name"
                  className="tool min-w-0 flex-1"
                />
                <button className="tool">Use name</button>
              </form>
              {intention && (
                <button onClick={() => choose("")}>Clear task</button>
              )}
            </div>
          )}
          <div>
            <div className="focus-clock" role="timer" aria-label="Time remaining">{time}</div>
            {active && mode === "focus" && (
              <progress className="folio-focus-progress" aria-label="Focus session elapsed" value={Math.max(0, focusMinutes * 60 - secondsLeft)} max={focusMinutes * 60} />
            )}
            {active && mode === "focus" && (
              <p className="text-sm tabular-nums">
                {minutes}:{String(elapsedSeconds).padStart(2, "0")} elapsed · {focusMinutes} min planned
              </p>
            )}
          </div>
          {ending ? (
            <>
              <p>
                {minutes
                  ? "Save " +
                    minutes +
                    (minutes === 1 ? " whole minute" : " whole minutes") +
                    (task ? " to this task?" : "?")
                  : "Less than one minute. No time will be logged."}
              </p>
              <button className="action" onClick={end}>
                {minutes ? "Log " + minutes + " min and end" : "End without saving"}
              </button>
              <button
                ref={cancelButton}
                onClick={() => {
                  cancel();
                  requestAnimationFrame(() => endButton.current?.focus());
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <div className="focus-play">
                <button
                  className="action"
                  onClick={() => {
                    setChoosing(false);
                    if (!active && !intention && selectedPaper) change({ intention: selectedPaper.name });
                    toggle();
                  }}
                >
                  {running ? <Pause size={18} /> : <Play size={18} />}
                  {running ? "Pause" : active ? "Resume" : "Start focus"}
                </button>
                {!full && (
                  <button type="button" className="focus-expand" aria-label="Full focus" title="Full focus"
                    aria-haspopup="dialog" onClick={() => {
                      setFull(true);
                      dialog.current?.showModal();
                    }}>
                    <Maximize2 size={18} aria-hidden />
                  </button>
                )}
              </div>
              <div className={active ? "min-h-11" : "hidden"}>
                {mode === "break" ? (
                  <button onClick={() => change(reset(clock))}>
                    Skip break
                  </button>
                ) : active ? (
                  <button ref={endButton} onClick={requestEnd}>
                    End session
                  </button>
                ) : null}
              </div>
            </>
          )}
        </>
      )}
      {status &&
        (clock.pending.length > 0 ||
          retry ||
          owner === "guest" ||
          status.includes("unavailable")) && (
          <div role="status" className="text-sm">
            {status} {retry && <button onClick={sync}>Retry now</button>}
          </div>
        )}
    </div>
  );

  return (
    <section className="focus-room folio-focus study-focus-paper study-paper-surface min-w-0 w-full"
      data-subject={scope} data-paper-palette={selectedPaper?.icon}>
      <dialog
        ref={dialog}
        aria-label="Full focus"
        className="study-paper-surface" data-subject={scope} data-paper-palette={selectedPaper?.icon}
        onClose={() => setFull(false)}
      >
        <div className="flex justify-end">
          <button
            className="flex items-center gap-2 border border-white/30 rounded-lg px-4"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
            Exit full focus
          </button>
        </div>
        {full && session}
      </dialog>
      {!full && session}
      {!full && !ending && shownRecent && (
        <Link href={noteSubjectHref(shownRecent.href, scope)} prefetch={false} className="folio-focus-resume">
          <BookOpen size={18} aria-hidden />
          <span><small>Continue reading{shownRecent.page ? ` · Page ${shownRecent.page}` : ""}</small>{shownRecent.title}</span>
          <ArrowRight size={16} aria-hidden />
        </Link>
      )}
      {!result && (
        <div className="focus-setup">
          <p className="text-sm font-medium">
            {active ? "Next session · " : ""}
            {selected.focusMinutes} min focus · {selected.breakMinutes} min
            break
          </p>
          <div role="group" aria-label={active ? "Next session duration" : "Session duration"} className="mt-3 flex flex-wrap justify-center gap-1 text-sm">
            {presets.map((p) => (
              <button
                key={p.label}
                onClick={() => duration(p.focusMinutes, p.breakMinutes)}
                aria-pressed={
                  !custom &&
                  selected.focusMinutes === p.focusMinutes &&
                  selected.breakMinutes === p.breakMinutes
                }
              >
                {p.label} · {p.focusMinutes}/{p.breakMinutes}
              </button>
            ))}
            <button
              aria-expanded={custom}
              aria-pressed={
                custom ||
                !presets.some(
                  (p) =>
                    p.focusMinutes === selected.focusMinutes &&
                    p.breakMinutes === selected.breakMinutes,
                )
              }
              onClick={() => setCustom(!custom)}
            >
              Custom duration
            </button>
          </div>
          {custom && (
            <form
              className="mt-3 flex flex-wrap justify-center gap-3 items-end"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                duration(Number(data.get("focus")), Number(data.get("break")));
              }}
            >
              <label className="grid text-sm">
                Focus (min)
                <input
                  className="tool"
                  required
                  type="number"
                  min={1}
                  max={240}
                  name="focus"
                  defaultValue={selected.focusMinutes}
                />
              </label>
              <label className="grid text-sm">
                Break (min)
                <input
                  className="tool"
                  required
                  type="number"
                  min={1}
                  max={120}
                  name="break"
                  defaultValue={selected.breakMinutes}
                />
              </label>
              <button className="tool">Apply duration</button>
            </form>
          )}
        </div>
      )}
      {subjectOptions.length > 0 && (
        <div className="focus-subject-dock subject-bottom-dock" title={scopeLocked ? "Finish this session to change subjects" : undefined}>
          <ReviewSubjects subjects={subjectOptions} selected={scope} onSelect={switchSubject} disabled={scopeLocked} />
        </div>
      )}
    </section>
  );
}
