"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import type { CourseSummary, OfficialDeckImportResult } from "@/lib/types";

type UploadResponse = {
  ok?: boolean;
  dryRun?: boolean;
  rows?: number;
  derivedKeys?: number;
  result?: OfficialDeckImportResult;
  error?: string;
  rowErrors?: string[];
  totalErrors?: number;
};

const inputClass =
  "w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-base";
const panelClass = "min-w-0 rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-5";

export function DeckAdmin({ courses }: { courses: CourseSummary[] }) {
  const router = useRouter();
  const uploadRef = useRef<HTMLFormElement>(null);
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const selected = courses.find((course) => course.id === courseId) ?? null;

  function resetFeedback() {
    setError(null);
    setRowErrors([]);
    setMessage(null);
  }

  function upload(dryRun: boolean) {
    const form = uploadRef.current;
    if (!form) return;

    const formData = new FormData(form);
    formData.set("courseId", courseId);
    formData.set("dryRun", String(dryRun));
    resetFeedback();

    startTransition(() => {
      void fetch("/api/admin/decks", { method: "POST", body: formData })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as UploadResponse | null;
          if (!response.ok) {
            setRowErrors(body?.rowErrors ?? []);
            const more = body?.totalErrors && body.rowErrors && body.totalErrors > body.rowErrors.length
              ? ` Showing ${body.rowErrors.length} of ${body.totalErrors} problems.`
              : "";
            throw new Error(`${body?.error ?? "Upload failed."}${more}`);
          }

          const autoKeys = body?.derivedKeys
            ? ` ${body.derivedKeys} rows have no card_key, so editing their question later will create a new card instead of updating it.`
            : "";

          if (body?.dryRun) {
            setMessage(`Checked ${body.rows} cards: no problems found.${autoKeys}`);
            return;
          }

          const result = body?.result;
          setMessage(
            result
              ? `Imported ${body?.rows} rows: ${result.cardsCreated} new cards, ${result.cardsUpdated} updated, ${result.cardsUnchanged} unchanged; ${result.subjectsCreated} new subjects, ${result.chaptersCreated} new chapters.${autoKeys}`
              : "Imported.",
          );
          form.reset();
          router.refresh();
        })
        .catch((uploadError: unknown) => {
          setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
        });
    });
  }

  function createCourse(form: HTMLFormElement) {
    const formData = new FormData(form);
    resetFeedback();
    startTransition(() => {
      void fetch("/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: formData.get("slug"), name: formData.get("name") }),
      })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          if (!response.ok) throw new Error(body?.error ?? "Course could not be created.");
          form.reset();
          setMessage("Course created. It stays hidden from students until you publish it.");
          router.refresh();
        })
        .catch((createError: unknown) => {
          setError(createError instanceof Error ? createError.message : "Course could not be created.");
        });
    });
  }

  function setPublished(course: CourseSummary, isPublished: boolean) {
    const verb = isPublished ? "Publish" : "Unpublish";
    const consequence = isPublished
      ? "Every signed-in student will see its cards."
      : "Students will stop seeing its cards. Their progress is kept.";

    if (!window.confirm(`${verb} ${course.name}? ${consequence}`)) {
      return;
    }

    resetFeedback();
    startTransition(() => {
      void fetch(`/api/admin/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished }),
      })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          if (!response.ok) throw new Error(body?.error ?? "Course could not be updated.");
          setMessage(`${course.name} is now ${isPublished ? "published" : "hidden from students"}.`);
          router.refresh();
        })
        .catch((publishError: unknown) => {
          setError(publishError instanceof Error ? publishError.message : "Course could not be updated.");
        });
    });
  }

  const totalCards = (course: CourseSummary) =>
    course.subjects.reduce((sum, subject) => sum + subject.chapters.reduce((inner, chapter) => inner + chapter.cardCount, 0), 0);

  return (
    <div className="grid gap-6">
      {message ? (
        <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
          <p>{error}</p>
          {rowErrors.length > 0 ? (
            <ul className="mt-2 list-disc pl-5">
              {rowErrors.map((rowError) => (
                <li key={rowError}>{rowError}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <form
          ref={uploadRef}
          className={panelClass}
          onSubmit={(event) => {
            event.preventDefault();
            upload(false);
          }}
        >
          <h3 className="text-xl font-semibold">Upload a deck</h3>
          <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
            Excel or CSV, one card per row. Re-uploading a sheet updates cards with the same <code>card_key</code> in place,
            so students keep their progress. Cards missing from the file are left alone.
          </p>
          <div className="mt-4 grid gap-3">
            <select
              value={courseId}
              onChange={(event) => setCourseId(event.target.value)}
              className={inputClass}
              disabled={courses.length === 0}
            >
              {courses.length === 0 ? <option value="">Create a course first</option> : null}
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                  {course.isPublished ? "" : " (hidden)"}
                </option>
              ))}
            </select>
            <input
              name="file"
              required
              type="file"
              accept=".xlsx,.xls,.csv"
              className={`${inputClass} border-dashed file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--accent)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white`}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isPending || !courseId}
              onClick={() => upload(true)}
              className="rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold disabled:opacity-50"
            >
              Check file
            </button>
            <button
              type="submit"
              disabled={isPending || !courseId}
              className="rounded-full bg-[color:var(--accent)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isPending ? "Working..." : "Import deck"}
            </button>
            <a
              href="/api/admin/decks/template"
              className="rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold"
            >
              Download template
            </a>
          </div>
          <p className="mt-4 text-xs leading-5 text-[color:var(--muted)]">
            Required columns: subject_code, subject_name, chapter_number, chapter_title, question, answer. Recommended:
            card_key (a stable ID like FR-03-012). Optional: topic, explanation, source_page.
          </p>
        </form>

        <form
          className={panelClass}
          onSubmit={(event) => {
            event.preventDefault();
            createCourse(event.currentTarget);
          }}
        >
          <h3 className="text-xl font-semibold">New course</h3>
          <div className="mt-4 grid gap-3">
            <input name="name" required placeholder="Course name, e.g. CA Final" className={inputClass} />
            <input name="slug" required placeholder="Short ID, e.g. ca-final" className={inputClass} />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="mt-4 rounded-full border border-[color:var(--border-soft)] px-5 py-3 text-sm font-semibold disabled:opacity-50"
          >
            Create course
          </button>
        </form>
      </section>

      {selected ? (
        <section className={panelClass}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-xl font-semibold">{selected.name}</h3>
              <p className="mt-1 text-sm text-[color:var(--muted)]">
                {selected.isPublished ? "Published: students can see it." : "Hidden from students."} · {selected.subjects.length} subjects ·{" "}
                {totalCards(selected)} active cards
              </p>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPublished(selected, !selected.isPublished)}
              className={`rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-50 ${
                selected.isPublished
                  ? "border border-rose-400/30 text-rose-500"
                  : "bg-[color:var(--accent)] text-white"
              }`}
            >
              {selected.isPublished ? "Unpublish" : "Publish"}
            </button>
          </div>
          {selected.subjects.length === 0 ? (
            <p className="mt-4 text-sm text-[color:var(--muted)]">No decks uploaded yet.</p>
          ) : (
            <div className="mt-4 grid gap-4">
              {selected.subjects.map((subject) => (
                <div key={subject.id}>
                  <p className="text-sm font-semibold">
                    {subject.code} · {subject.name}
                  </p>
                  <ul className="mt-2 grid gap-1 text-sm text-[color:var(--foreground-soft)]">
                    {subject.chapters.map((chapter) => (
                      <li key={chapter.id} className="flex justify-between gap-4 border-b border-[color:var(--border-soft)] py-1">
                        <span>
                          Ch {chapter.number} · {chapter.title}
                        </span>
                        <span className="text-[color:var(--muted)]">{chapter.cardCount} cards</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
