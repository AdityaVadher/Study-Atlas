"use client";

import { BookOpenCheck, Check, ChevronDown, Flame, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { CourseChapterRecord, CourseTrackData } from "@/lib/types";

const stepKeys = ["lectureDone", "revision1Done", "revision2Done", "revision3Done"] as const;
const stepLabels = ["Lecture", "Rev 1", "Rev 2", "Rev 3"] as const;
const difficultyOptions = [
  { value: "easy", label: "Easy", className: "border-emerald-400/40 bg-emerald-400/15 text-emerald-700 dark:text-emerald-200" },
  { value: "medium", label: "Medium", className: "border-amber-400/40 bg-amber-400/15 text-amber-700 dark:text-amber-200" },
  { value: "difficult", label: "Difficult", className: "border-rose-400/40 bg-rose-400/15 text-rose-700 dark:text-rose-200" },
] as const;

function stepClass(done: boolean) {
  return done
    ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-white"
    : "border-[color:var(--border-soft)] bg-[color:var(--panel)] text-[color:var(--muted)]";
}

function difficultyClass(difficulty: CourseChapterRecord["difficulty"]) {
  return difficultyOptions.find((option) => option.value === difficulty)?.className ?? difficultyOptions[1].className;
}

function priorityClass(priority: CourseChapterRecord["priorityLabel"]) {
  if (priority === "High yield") {
    return "border-blue-400/40 bg-blue-400/15 text-blue-700 dark:text-blue-200";
  }

  if (priority === "Build mastery") {
    return "border-orange-400/40 bg-orange-400/15 text-orange-700 dark:text-orange-200";
  }

  return "border-emerald-400/40 bg-emerald-400/15 text-emerald-700 dark:text-emerald-200";
}

function chapterCompletion(chapter: CourseChapterRecord) {
  const done = stepKeys.filter((key) => chapter[key]).length;
  return Math.round((done / stepKeys.length) * 100);
}

function subjectCompletion(chapters: CourseChapterRecord[]) {
  if (chapters.length === 0) {
    return 0;
  }

  const doneSteps = chapters.reduce(
    (total, chapter) => total + stepKeys.filter((key) => chapter[key]).length,
    0,
  );

  return Math.round((doneSteps / (chapters.length * stepKeys.length)) * 100);
}

function subjectLectureCompletion(chapters: CourseChapterRecord[]) {
  if (chapters.length === 0) {
    return 0;
  }

  const done = chapters.filter((chapter) => chapter.lectureDone).length;
  return Math.round((done / chapters.length) * 100);
}

function subjectRevisionCompletion(chapters: CourseChapterRecord[]) {
  if (chapters.length === 0) {
    return 0;
  }

  const done = chapters.reduce(
    (total, chapter) =>
      total + Number(chapter.revision1Done) + Number(chapter.revision2Done) + Number(chapter.revision3Done),
    0,
  );

  return Math.round((done / (chapters.length * 3)) * 100);
}

export function CourseTrackBoard({ data }: { data: CourseTrackData }) {
  const router = useRouter();
  const [subjectName, setSubjectName] = useState("");
  const [chapterTitles, setChapterTitles] = useState<Record<string, string>>({});
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function refreshAfter(request: Promise<Response>) {
    setError(null);
    startTransition(() => {
      void request
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Course track update failed.");
          }
          setSelectedChapterIds([]);
          router.refresh();
        })
        .catch((requestError: unknown) => {
          setError(
            requestError instanceof Error ? requestError.message : "Course track update failed.",
          );
        });
    });
  }

  function addSubject() {
    refreshAfter(
      fetch("/api/course-track/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectName }),
      }),
    );
    setSubjectName("");
  }

  function addChapter(subjectId: string) {
    const title = chapterTitles[subjectId] ?? "";
    refreshAfter(
      fetch("/api/course-track/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId, title }),
      }),
    );
    setChapterTitles((current) => ({ ...current, [subjectId]: "" }));
  }

  function updateChapter(chapter: CourseChapterRecord, key: (typeof stepKeys)[number]) {
    refreshAfter(
      fetch(`/api/course-track/chapters/${chapter.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lectureDone: chapter.lectureDone,
          revision1Done: chapter.revision1Done,
          revision2Done: chapter.revision2Done,
          revision3Done: chapter.revision3Done,
          difficulty: chapter.difficulty,
          [key]: !chapter[key],
        }),
      }),
    );
  }

  function updateDifficulty(chapter: CourseChapterRecord, difficulty: CourseChapterRecord["difficulty"]) {
    refreshAfter(
      fetch(`/api/course-track/chapters/${chapter.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lectureDone: chapter.lectureDone,
          revision1Done: chapter.revision1Done,
          revision2Done: chapter.revision2Done,
          revision3Done: chapter.revision3Done,
          difficulty,
        }),
      }),
    );
  }

  function deleteSubject(subjectId: string, subjectNameToDelete: string) {
    if (!window.confirm(`Delete ${subjectNameToDelete} and all of its chapters?`)) {
      return;
    }

    refreshAfter(
      fetch(`/api/course-track/subjects/${subjectId}`, {
        method: "DELETE",
      }),
    );
  }

  function deleteChapter(chapterId: string, chapterTitle: string) {
    if (!window.confirm(`Delete ${chapterTitle}?`)) {
      return;
    }

    refreshAfter(
      fetch(`/api/course-track/chapters/${chapterId}`, {
        method: "DELETE",
      }),
    );
  }

  function toggleChapterSelection(chapterId: string) {
    setSelectedChapterIds((current) =>
      current.includes(chapterId)
        ? current.filter((id) => id !== chapterId)
        : [...current, chapterId],
    );
  }

  function toggleSubjectSelection(chapterIds: string[]) {
    const selectedInSubject = chapterIds.filter((id) => selectedChapterIds.includes(id));
    const shouldSelectAll = selectedInSubject.length !== chapterIds.length;

    setSelectedChapterIds((current) => {
      const withoutSubject = current.filter((id) => !chapterIds.includes(id));
      return shouldSelectAll ? [...withoutSubject, ...chapterIds] : withoutSubject;
    });
  }

  const heatCells = data.subjects.flatMap((subject) =>
    subject.chapters.map((chapter) => ({
      id: chapter.id,
      subject: subject.name,
      title: chapter.title,
      completion: chapterCompletion(chapter),
    })),
  );

  return (
    <div className="grid gap-5">
      <section className="rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[color:var(--muted)]">
              Course progress
            </p>
            <h3 className="mt-3 text-3xl font-semibold">{data.stats.completionPercent}% complete</h3>
            <p className="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
              {data.stats.chapters} chapters across {data.stats.subjects} subjects. Lectures are{" "}
              {data.stats.lecturePercent}% done; revisions are {data.stats.revisionPercent}% done.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Subjects", data.stats.subjects],
              ["Chapters", data.stats.chapters],
              ["Steps done", data.stats.completedSteps],
              ["Total steps", data.stats.totalSteps],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                  {label}
                </p>
                <p className="mt-2 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-10 gap-1 sm:grid-cols-[repeat(16,minmax(0,1fr))] md:grid-cols-[repeat(24,minmax(0,1fr))]">
          {heatCells.length === 0 ? (
            <p className="col-span-full rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
              Add subjects and chapters to start building your progress heatmap.
            </p>
          ) : null}
          {heatCells.map((cell) => (
            <span
              key={cell.id}
              title={`${cell.subject}: ${cell.title} (${cell.completion}%)`}
              className="aspect-square rounded-[0.35rem] border border-[color:var(--border-soft)]"
              style={{
                background:
                  cell.completion >= 100
                    ? "var(--accent)"
                    : cell.completion >= 50
                      ? "var(--heat-3)"
                      : cell.completion > 0
                        ? "var(--heat-2)"
                        : "var(--panel)",
              }}
            />
          ))}
        </div>
      </section>

      <section className="grid gap-4 rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-[240px] flex-1 gap-2">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[color:var(--muted)]">
              Add subject
            </span>
            <input
              value={subjectName}
              onChange={(event) => setSubjectName(event.target.value)}
              placeholder="e.g. Audit, FR, DT"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--border-strong)]"
            />
          </label>
          <button
            type="button"
            onClick={addSubject}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-[color:var(--accent)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            Add subject
          </button>
        </div>
        {error ? <p className="text-sm text-rose-500">{error}</p> : null}
      </section>

      <section className="grid gap-4">
        {data.subjects.map((subject) => {
          const progress = subjectCompletion(subject.chapters);
          const lectureProgress = subjectLectureCompletion(subject.chapters);
          const revisionProgress = subjectRevisionCompletion(subject.chapters);
          const subjectChapterIds = subject.chapters.map((chapter) => chapter.id);
          const selectedSubjectChapterIds = subjectChapterIds.filter((id) =>
            selectedChapterIds.includes(id),
          );
          const hasSelectedChapters = selectedSubjectChapterIds.length > 0;

          return (
            <details
              key={subject.id}
              className="group overflow-hidden rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] shadow-[0_16px_45px_var(--shadow-color)]"
            >
              <summary className="cursor-pointer list-none p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="rounded-xl bg-[color:var(--accent-soft)] p-3 text-[color:var(--accent)]">
                      <BookOpenCheck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="line-clamp-1 text-xl font-semibold">{subject.name}</h3>
                      <p className="text-sm text-[color:var(--muted)]">
                        {subject.chapters.length} chapter{subject.chapters.length === 1 ? "" : "s"} · {progress}% overall
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        deleteSubject(subject.id, subject.name);
                      }}
                      disabled={isPending}
                      className="inline-flex aspect-square h-9 items-center justify-center rounded-full border border-rose-400/30 bg-rose-500/10 text-rose-600 transition hover:border-rose-500 disabled:opacity-60"
                      title={`Delete ${subject.name}`}
                      aria-label={`Delete ${subject.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <div className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-xs font-semibold text-[color:var(--foreground-soft)]">
                      <span className="hidden group-open:inline">Hide chapters</span>
                      <span className="group-open:hidden">Show chapters</span>
                      <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
                    </div>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                      <span>Lectures</span>
                      <span>{lectureProgress}%</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-[color:var(--panel)]">
                      <div
                        className="h-full rounded-full bg-[color:var(--accent)] transition-[width]"
                        style={{ width: `${lectureProgress}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                      <span>Revisions</span>
                      <span>{revisionProgress}%</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-[color:var(--panel)]">
                      <div
                        className="h-full rounded-full bg-[color:var(--heat-3)] transition-[width]"
                        style={{ width: `${revisionProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </summary>

              <div className="border-t border-[color:var(--border-soft)] p-5 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={chapterTitles[subject.id] ?? ""}
                    onChange={(event) =>
                      setChapterTitles((current) => ({
                        ...current,
                        [subject.id]: event.target.value,
                      }))
                    }
                    placeholder="New chapter"
                    className="min-h-11 min-w-[min(220px,100%)] flex-1 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm outline-none focus:border-[color:var(--border-strong)]"
                  />
                  <button
                    type="button"
                    onClick={() => addChapter(subject.id)}
                    disabled={isPending}
                    className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm font-semibold disabled:opacity-60"
                  >
                    Add chapter
                  </button>
                  {subject.chapters.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleSubjectSelection(subjectChapterIds)}
                        className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm font-semibold disabled:opacity-60"
                      >
                        {selectedSubjectChapterIds.length === subject.chapters.length
                          ? "Clear selection"
                          : "Select all"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const count = selectedSubjectChapterIds.length;
                          if (count === 0) {
                            return;
                          }
                          if (!window.confirm(`Delete ${count} selected chapter${count === 1 ? "" : "s"} from ${subject.name}?`)) {
                            return;
                          }
                          refreshAfter(
                            fetch("/api/course-track/chapters", {
                              method: "DELETE",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ ids: selectedSubjectChapterIds }),
                            }),
                          );
                        }}
                        disabled={!hasSelectedChapters || isPending}
                        className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-600 transition hover:border-rose-500 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete selected ({selectedSubjectChapterIds.length})
                      </button>
                    </>
                  ) : null}
                </div>

                <div className="mt-4 max-h-[360px] overflow-y-auto pr-2">
                  <div className="grid gap-3">
                    {subject.chapters.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-sm text-[color:var(--muted)]">
                        Add chapters to track lectures and revisions.
                      </p>
                    ) : null}
                    {subject.chapters.map((chapter) => (
                      <div key={chapter.id} className="grid gap-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4 lg:grid-cols-[1fr_auto] lg:items-center">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex size-11 items-center justify-center" title={`Select ${chapter.title}`}>
                              <input
                                type="checkbox"
                                checked={selectedChapterIds.includes(chapter.id)}
                                onChange={() => toggleChapterSelection(chapter.id)}
                                className="h-4 w-4 accent-[color:var(--accent)]"
                                aria-label={`Select ${chapter.title}`}
                              />
                            </label>
                            <h4 className="font-semibold">{chapter.title}</h4>
                            <span className={`rounded-full border px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] ${difficultyClass(chapter.difficulty)}`}>
                              {chapter.difficulty}
                            </span>
                            <span className={`rounded-full border px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] ${priorityClass(chapter.priorityLabel)}`}>
                              {chapter.priorityLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[color:var(--muted)]">
                            Mastery {chapter.masteryScore}% · Yield {chapter.highYieldScore}% · {chapter.priorityReason}
                          </p>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--panel-strong)]">
                            <div
                              className="h-full rounded-full bg-[color:var(--accent)]"
                              style={{ width: `${chapterCompletion(chapter)}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={chapter.difficulty}
                            onChange={(event) =>
                              updateDifficulty(chapter, event.target.value as CourseChapterRecord["difficulty"])
                            }
                            className="min-h-11 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2 text-xs font-semibold"
                            aria-label={`Difficulty for ${chapter.title}`}
                          >
                            {difficultyOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                          {stepKeys.map((key, index) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => updateChapter(chapter, key)}
                              className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition ${stepClass(chapter[key])}`}
                            >
                              {chapter[key] ? <Check className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                              {stepLabels[index]}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => deleteChapter(chapter.id, chapter.title)}
                            disabled={isPending}
                            className="inline-flex aspect-square h-9 items-center justify-center rounded-full border border-rose-400/30 bg-rose-500/10 text-rose-600 transition hover:border-rose-500 disabled:opacity-60"
                            title={`Delete ${chapter.title}`}
                            aria-label={`Delete ${chapter.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </details>
          );
        })}
      </section>

      {data.subjects.length === 0 ? (
        <section className="rounded-[1.25rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-6 text-center">
          <Flame className="mx-auto h-8 w-8 text-[color:var(--accent)]" />
          <h3 className="mt-3 text-xl font-semibold">Start with one subject</h3>
          <p className="mt-2 text-sm text-[color:var(--muted)]">
            Add your first subject, then add chapters and tick lectures/revisions as you finish them.
          </p>
        </section>
      ) : null}
    </div>
  );
}
