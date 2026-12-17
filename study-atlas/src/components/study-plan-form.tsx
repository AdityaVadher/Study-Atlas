"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Check, Plus, CalendarDays } from "lucide-react";
import {
  courses,
  groups,
  subjectsByGroup,
  weekdays,
  daysBetween,
  examLabel,
  planSchema,
  planStart,
  upcomingRevision,
  type StudyPlan,
} from "@/lib/study-plan";
import type { AppSettings } from "@/lib/types";
import { studySubjectKey } from "@/lib/study-subjects";

type Course = (typeof courses)[number];
type Group = (typeof groups)[number];
function options(course: Course, group: Group) {
  if (course === "Other") return [];
  const rows = subjectsByGroup[course];
  return rows.length === 1 || group === "Both groups"
    ? rows.flat()
    : rows[group === "Group 1" ? 0 : 1];
}

export function StudyPlanForm({
  settings,
  owner,
  today,
}: {
  settings: AppSettings;
  owner: string;
  today: string;
}) {
  const router = useRouter();
  const previous = settings.studyPlan;
  const initial = previous
    ? (courses.find((c) => c === previous.course) ?? "Other")
    : "CA Final";
  const [course, setCourse] = useState<Course>(initial);
  const [custom, setCustom] = useState(
    initial === "Other" ? (previous?.course ?? "") : "",
  );
  const [group, setGroup] = useState<Group>(previous?.group ?? "Both groups");
  const [subjects, setSubjects] = useState(
    previous?.subjects ?? options(course, group),
  );
  const [extra, setExtra] = useState("");
  const [date, setDate] = useState(previous?.examDate ?? "");
  const [minutes, setMinutes] = useState(String(settings.dailyFocusMinutes));
  const [days, setDays] = useState(previous?.days ?? [0, 1, 2, 3, 4, 5]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const grouped = course === "CA Final" || course === "CA Intermediate";
  const offered = options(course, group);
  // Saved plans may hold short codes (AFM) for offered papers. Match them by
  // subject key so each paper appears once, under its offered name.
  const offeredKeys = new Set(offered.map(studySubjectKey));
  const available = [
    ...offered,
    ...subjects.filter((s, i) => !offeredKeys.has(studySubjectKey(s)) &&
      subjects.findIndex((t) => studySubjectKey(t) === studySubjectKey(s)) === i),
  ];
  const plan: StudyPlan = {
    course: course === "Other" ? custom.trim() : course,
    group: grouped ? group : null,
    subjects,
    days,
    examDate: date,
    start: today,
  };
  plan.start = planStart(plan, previous, today);
  const remaining = date ? daysBetween(today, date) : null;
  const valid = planSchema.safeParse(plan).success;
  const next = valid ? upcomingRevision(plan, today) : null;

  function addSubject() {
    const name = extra.trim();
    if (!name) return;
    if (subjects.length >= 20) return setError("Choose up to 20 subjects.");
    if (subjects.some((s) => studySubjectKey(s) === studySubjectKey(name)))
      return setError("That subject is already selected.");
    setSubjects([...subjects, name]);
    setExtra("");
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (extra.trim())
      return setError("Add the subject you typed or clear the field.");
    if (!subjects.length) return setError("Select at least one subject.");
    if (!days.length) return setError("Choose at least one revision day.");
    if (!valid)
      return setError("Check the course, exam date and subject selection.");
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Study-Owner": owner },
        body: JSON.stringify({
          studyPlan: plan,
          dailyFocusMinutes: Number(minutes),
        }),
        signal: AbortSignal.timeout(20000),
      });
      const body = await response.json();
      if (!response.ok || !body.settings?.studyPlan) {
        setError(
          response.status === 409
            ? body.error
            : "Could not save your plan. Check your details and try again.",
        );
        setSaving(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError(
        "Your plan is still here. Check your connection and try saving again.",
      );
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="mx-auto w-full min-w-0 max-w-5xl grid gap-5 [overflow-wrap:anywhere]">
      <header className="page-heading">
        <h1 className="headline">
          {previous ? "Edit your study plan" : "Set up your study plan"}
        </h1>
        <Link href="/" className="tool">
          {previous ? "Cancel" : "Skip for now"}
        </Link>
      </header>
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr] items-start">
        <fieldset disabled={saving} className="surface min-w-0 grid gap-5">
          <h2>Your exam</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 font-semibold min-w-0">
              Course
              <select
                value={course}
                onChange={(e) => {
                  const value = e.target.value as Course;
                  setCourse(value);
                  setSubjects(options(value, group));
                  setExtra("");
                }}
              >
                {courses.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 font-semibold min-w-0">
              Target exam date
              <input
                className="w-full"
                type="date"
                required
                min={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>
          {course === "Other" && (
            <label className="grid gap-2 font-semibold">
              Course name
              <input
                required
                maxLength={80}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            </label>
          )}
          {grouped && (
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Exam group"
            >
              {groups.map((g) => (
                <button
                  type="button"
                  className="tool"
                  key={g}
                  aria-pressed={group === g}
                  onClick={() => {
                    if (g !== group) {
                      setGroup(g);
                      setSubjects(options(course, g));
                    }
                  }}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          <div>
            <h2>Subjects</h2>
            <p className="subtle mb-3">
              One subject per revision day, in selection order. This won’t change Course Track.
            </p>
            <div className="grid gap-2">
              {available.map((name) => {
                const key = studySubjectKey(name);
                const active = subjects.some((s) => studySubjectKey(s) === key);
                return (
                  <button
                    type="button"
                    key={name}
                    aria-pressed={active}
                    className="flex items-center gap-3 text-left rounded-xl border border-transparent min-h-12 px-3 py-2 text-[var(--muted)] aria-pressed:text-[var(--foreground)] aria-pressed:bg-[var(--panel-strong)] aria-pressed:shadow-[0_1px_2px_#171c3610]"
                    onClick={() =>
                      setSubjects(
                        active
                          ? subjects.filter((s) => studySubjectKey(s) !== key)
                          : [...subjects, name],
                      )
                    }
                  >
                    <span className={`grid size-5 shrink-0 place-items-center rounded-md border ${active ? "border-transparent bg-[var(--highlight)] text-[var(--on-action)]" : "border-[var(--border-strong)]"}`}>
                      {active && <Check size={16} />}
                    </span>
                    <span className="min-w-0">{name}</span>
                  </button>
                );
              })}
            </div>
            <label htmlFor="extra-subject" className="mt-3 block text-sm font-semibold">Additional subject</label>
            <div className="mt-2 flex gap-2">
              <input
                className="flex-1 w-0"
                id="extra-subject"
                placeholder="Add a subject"
                maxLength={100}
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSubject();
                  }
                }}
              />
              <button className="tool" type="button" onClick={addSubject}>
                <Plus size={16} /> Add
              </button>
            </div>
          </div>
        </fieldset>
        <fieldset disabled={saving} className="surface min-w-0 grid gap-5">
          <h2>Revision routine</h2>
          <label className="grid gap-2 font-semibold">
            Daily focus goal (minutes)
            <input
              type="number"
              required
              min={15}
              max={720}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
          <div>
            <p className="font-semibold mb-2">Revision days</p>
            <div
              className="grid grid-cols-4 sm:grid-cols-7 gap-1"
              role="group"
              aria-label="Revision days"
            >
              {weekdays.map((day, i) => (
                <button
                  type="button"
                  key={day}
                  className="tool !px-0 !text-xs"
                  aria-pressed={days.includes(i)}
                  onClick={() =>
                    setDays(
                      days.includes(i)
                        ? days.filter((d) => d !== i)
                        : [...days, i].sort(),
                    )
                  }
                >
                  {day}
                </button>
              ))}
            </div>
          </div>
          <div
            className="rounded-2xl p-4 bg-[var(--accent-soft)] grid gap-2"
            aria-live="polite"
          >
            <div className="flex gap-2 items-center font-semibold">
              <CalendarDays size={18} />
              {date ? examLabel(plan) : "Your week"}
            </div>
            {remaining !== null && (
              <strong className="text-2xl">
                {remaining < 0
                  ? "Update your exam date"
                  : remaining === 0
                    ? "Exam today"
                    : remaining === 1
                      ? "1 day left"
                      : remaining + " days left"}
              </strong>
            )}
            <span>
              {subjects.length} {subjects.length === 1 ? "subject" : "subjects"}{" "}
              · {days.length} revision {days.length === 1 ? "day" : "days"} per
              week
            </span>
            {next ? (
              <strong>Revise {next.label === "Today" ? "today" : "on " + next.label}: {next.subject}</strong>
            ) : valid && remaining !== null && remaining > 0 ? (
              <span>No revision day before this exam. Choose an earlier weekday.</span>
            ) : null}
          </div>
          {error && (
            <p role="alert" className="text-sm font-semibold">
              {error}
            </p>
          )}
          <button className="action" type="submit">
            {saving ? "Saving…" : "Save study plan"}
            <ArrowRight size={17} />
          </button>
        </fieldset>
      </div>
    </form>
  );
}
