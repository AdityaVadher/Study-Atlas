"use client";

import { format, formatDistanceToNow } from "date-fns";
import {
  BookCopy,
  BrainCircuit,
  CalendarClock,
  FileArchive,
  FileQuestion,
  Highlighter,
  Layers3,
  LibraryBig,
  NotebookPen,
  ScanText,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import type { DashboardData, MaterialCategory } from "@/lib/types";

const categoryLabel: Record<MaterialCategory, string> = {
  textbook: "Textbook",
  "past-paper": "Past Paper",
  "question-bank": "Question Bank",
};

const ratingOptions = [
  { label: "Again", value: 1 },
  { label: "Hard", value: 3 },
  { label: "Good", value: 4 },
  { label: "Easy", value: 5 },
];

function Panel(props: {
  eyebrow: string;
  title: string;
  description?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[2rem] border border-white/60 bg-white/75 p-6 shadow-[0_24px_80px_rgba(17,56,45,0.08)] backdrop-blur ${props.className ?? ""}`}
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-900/55">
            {props.eyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-emerald-950">
            {props.title}
          </h2>
          {props.description ? (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-950/70">
              {props.description}
            </p>
          ) : null}
        </div>
        <div className="rounded-2xl border border-amber-200/70 bg-amber-50 p-3 text-amber-700">
          {props.icon}
        </div>
      </div>
      {props.children}
    </section>
  );
}

export function StudyHub({ dashboardData }: { dashboardData: DashboardData }) {
  const router = useRouter();
  const activeProvider =
    dashboardData.llm.providers.find((provider) => provider.provider === dashboardData.llm.provider)
      ?.label ?? "LLM";
  const formRef = useRef<HTMLFormElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isUploading, startUploadTransition] = useTransition();
  const [isReviewing, startReviewTransition] = useTransition();

  async function uploadMaterial(formData: FormData) {
    setUploadError(null);
    const response = await fetch("/api/materials", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      throw new Error(payload?.error ?? "The upload did not finish successfully.");
    }

    formRef.current?.reset();
    setFileInputKey((current) => current + 1);
    router.refresh();
  }

  async function review(cardId: string, rating: number) {
    setReviewError(null);
    setActiveCardId(cardId);

    const response = await fetch("/api/review", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ cardId, rating }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      throw new Error(payload?.error ?? "The review result could not be saved.");
    }

    router.refresh();
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-[2.6rem] border border-white/70 bg-[linear-gradient(135deg,rgba(249,247,239,0.95),rgba(231,243,234,0.93))] px-6 py-8 shadow-[0_24px_90px_rgba(20,59,45,0.14)] sm:px-8">
        <div className="absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(circle_at_top,rgba(255,188,119,0.26),transparent_58%)]" />
        <div className="absolute -left-10 top-12 h-28 w-28 rounded-full bg-emerald-500/12 blur-3xl" />
        <div className="absolute bottom-0 right-12 h-32 w-32 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.35em] text-emerald-900/55">
              Study Atlas
            </p>
            <h1 className="mt-4 max-w-3xl font-display text-5xl leading-none text-emerald-950 sm:text-6xl">
              Turn your textbooks and old papers into a living revision system.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-emerald-950/72 sm:text-lg">
              Upload textbooks, past papers, and question banks. The app extracts
              study-ready notes, builds flashcards, surfaces repeated exam topics,
              and points you back to the exact textbook lines worth revising.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-sm text-emerald-950/80">
              <span className="rounded-full border border-emerald-900/12 bg-white/75 px-4 py-2">
                PDF parsing + OCR fallback
              </span>
              <span className="rounded-full border border-emerald-900/12 bg-white/75 px-4 py-2">
                Auto notes, summaries, flashcards
              </span>
              <span className="rounded-full border border-emerald-900/12 bg-white/75 px-4 py-2">
                Spaced revision queue
              </span>
            </div>
            <div className="mt-5 inline-flex rounded-full border border-emerald-900/12 bg-white/80 px-4 py-2 text-sm text-emerald-950/78">
              {dashboardData.llm.connected
                ? `${activeProvider} connected: ${dashboardData.llm.model}`
                : "No LLM provider connected yet. Set GEMINI_API_KEY, OPENROUTER_API_KEY, or GROQ_API_KEY to switch from local heuristics to LLM generation."}
            </div>
          </div>
          <div className="grid gap-3 rounded-[2rem] border border-white/70 bg-white/70 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
            {[
              {
                label: "Textbooks",
                value: dashboardData.stats.textbooks,
                icon: <LibraryBig className="h-5 w-5" />,
              },
              {
                label: "Exam Sources",
                value:
                  dashboardData.stats.papers +
                  dashboardData.stats.questionBanks,
                icon: <ScanText className="h-5 w-5" />,
              },
              {
                label: "Cards Ready",
                value: dashboardData.stats.totalCards,
                icon: <Layers3 className="h-5 w-5" />,
              },
              {
                label: "Due Today",
                value: dashboardData.stats.dueCards,
                icon: <CalendarClock className="h-5 w-5" />,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-[1.4rem] border border-emerald-900/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(243,248,245,0.82))] p-4"
              >
                <div className="flex items-center justify-between text-emerald-900/70">
                  <span className="text-sm font-medium">{stat.label}</span>
                  {stat.icon}
                </div>
                <div className="mt-4 text-4xl font-semibold text-emerald-950">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel
          eyebrow="Ingest"
          title="Build your study library"
          description="Upload a PDF or image scan, or paste content directly. Textbooks become notes and flashcards. Past papers and question banks also feed topic intelligence."
          icon={<FileArchive className="h-6 w-6" />}
        >
          <form
            ref={formRef}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              startUploadTransition(() => {
                void uploadMaterial(formData).catch((error: unknown) => {
                  setUploadError(
                    error instanceof Error
                      ? error.message
                      : "The upload did not finish successfully.",
                  );
                });
              });
            }}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium text-emerald-950">
                Title
                <input
                  name="title"
                  required
                  placeholder="NCERT Biology Class 12"
                  className="rounded-2xl border border-emerald-900/12 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-600"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-emerald-950">
                Subject
                <input
                  name="subject"
                  placeholder="Biology"
                  className="rounded-2xl border border-emerald-900/12 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-600"
                />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-[0.9fr_1.1fr]">
              <label className="grid gap-2 text-sm font-medium text-emerald-950">
                Material Type
                <select
                  name="category"
                  defaultValue="textbook"
                  className="rounded-2xl border border-emerald-900/12 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-600"
                >
                  <option value="textbook">Textbook</option>
                  <option value="past-paper">Past Paper</option>
                  <option value="question-bank">Question Bank</option>
                </select>
              </label>
              <label className="grid gap-2 text-sm font-medium text-emerald-950">
                Upload File
                <input
                  key={fileInputKey}
                  name="file"
                  type="file"
                  accept=".pdf,.txt,.md,image/*"
                  className="rounded-2xl border border-dashed border-emerald-900/18 bg-white px-4 py-3 text-sm text-emerald-950/78 file:mr-3 file:rounded-full file:border-0 file:bg-emerald-950 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
                />
              </label>
            </div>

            <label className="grid gap-2 text-sm font-medium text-emerald-950">
              Or paste text
              <textarea
                name="pastedText"
                rows={8}
                placeholder="Paste chapter content, solutions, or typed notes here if you do not want to upload a file."
                className="rounded-[1.6rem] border border-emerald-900/12 bg-white px-4 py-4 text-sm leading-6 outline-none transition focus:border-emerald-600"
              />
            </label>

            {uploadError ? (
              <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {uploadError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm leading-6 text-emerald-950/66">
                Text PDFs are parsed directly. Image uploads and scanned PDFs use OCR
                so old question papers can still feed the topic map.
              </p>
              <button
                type="submit"
                disabled={isUploading}
                className="rounded-full bg-emerald-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isUploading ? "Analyzing..." : "Add To Study Atlas"}
              </button>
            </div>
          </form>
        </Panel>

        <Panel
          eyebrow="Revise"
          title="Today's spaced review"
          description="Each new flashcard enters the queue immediately. Rate your recall and the app reschedules it automatically."
          icon={<BrainCircuit className="h-6 w-6" />}
        >
          <div className="grid gap-4">
            {dashboardData.dueCards.length === 0 ? (
              <div className="rounded-[1.8rem] border border-dashed border-emerald-900/16 bg-emerald-50/55 p-6 text-sm leading-6 text-emerald-950/72">
                No cards are due right now. Add a textbook or question source and
                the queue will start filling up.
              </div>
            ) : null}

            {dashboardData.dueCards.map((card) => (
              <article
                key={card.id}
                className="rounded-[1.6rem] border border-emerald-900/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.95),rgba(244,248,245,0.88))] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-900/48">
                      {card.topic}
                    </p>
                    <h3 className="mt-2 text-lg font-semibold text-emerald-950">
                      {card.prompt}
                    </h3>
                  </div>
                  <span className="rounded-full border border-amber-200/70 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-800">
                    {card.materialTitle}
                  </span>
                </div>

                <details className="mt-4 rounded-[1.2rem] border border-emerald-900/8 bg-white/80 px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-emerald-900">
                    Reveal answer
                  </summary>
                  <p className="mt-3 text-sm leading-6 text-emerald-950/76">
                    {card.answer}
                  </p>
                </details>

                <p className="mt-3 text-sm leading-6 text-emerald-950/62">
                  Source line: {card.sourceExcerpt}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {ratingOptions.map((option) => (
                    <button
                      key={`${card.id}-${option.label}`}
                      type="button"
                      disabled={isReviewing && activeCardId === card.id}
                      className="rounded-full border border-emerald-900/12 bg-white px-4 py-2 text-sm font-medium text-emerald-950 transition hover:border-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={() => {
                        startReviewTransition(() => {
                          void review(card.id, option.value)
                            .catch((error: unknown) => {
                              setReviewError(
                                error instanceof Error
                                  ? error.message
                                  : "The review result could not be saved.",
                              );
                            })
                            .finally(() => {
                              setActiveCardId(null);
                            });
                        });
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </article>
            ))}

            {reviewError ? (
              <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {reviewError}
              </p>
            ) : null}
          </div>
        </Panel>
      </div>

      <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        <Panel
          eyebrow="Topic Map"
          title="What keeps showing up in exams"
          description="Repeated topics from papers and question banks are matched back to the strongest textbook excerpts so you know exactly what to re-read."
          icon={<Highlighter className="h-6 w-6" />}
        >
          <div className="grid gap-4">
            {dashboardData.topicInsights.length === 0 ? (
              <div className="rounded-[1.8rem] border border-dashed border-emerald-900/16 bg-emerald-50/55 p-6 text-sm leading-6 text-emerald-950/72">
                Upload at least one textbook and one past paper or question bank to
                generate topic-linking insights.
              </div>
            ) : null}

            {dashboardData.topicInsights.map((topic) => (
              <article
                key={topic.topic}
                className="rounded-[1.7rem] border border-emerald-900/10 bg-white/88 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-900/48">
                      repeated topic
                    </p>
                    <h3 className="mt-2 text-xl font-semibold text-emerald-950">
                      {topic.topic}
                    </h3>
                  </div>
                  <span className="rounded-full border border-emerald-900/12 bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-900">
                    {topic.frequency} mentions
                  </span>
                </div>

                {topic.sampleQuestions.length > 0 ? (
                  <div className="mt-4 rounded-[1.2rem] border border-amber-200/70 bg-amber-50/80 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-900/60">
                      Example prompts
                    </p>
                    <p className="mt-2 text-sm leading-6 text-amber-950/78">
                      {topic.sampleQuestions.join(" • ")}
                    </p>
                  </div>
                ) : null}

                <div className="mt-4 grid gap-3">
                  {topic.highlights.map((highlight) => (
                    <div
                      key={`${topic.topic}-${highlight.materialId}-${highlight.excerpt}`}
                      className="rounded-[1.2rem] border border-emerald-900/8 bg-emerald-50/55 p-4"
                    >
                      <p className="text-sm font-semibold text-emerald-950">
                        {highlight.materialTitle}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-emerald-950/74">
                        {highlight.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </Panel>

        <Panel
          eyebrow="Study Kit"
          title="Summaries and note clusters"
          description="Every upload gets boiled down into compact revision material so you can move from reading to active recall faster."
          icon={<NotebookPen className="h-6 w-6" />}
        >
          <div className="grid gap-4">
            {dashboardData.studyGuides.length === 0 ? (
              <div className="rounded-[1.8rem] border border-dashed border-emerald-900/16 bg-emerald-50/55 p-6 text-sm leading-6 text-emerald-950/72">
                Your summaries and notes will appear here after the first upload.
              </div>
            ) : null}

            {dashboardData.studyGuides.map((guide) => (
              <article
                key={guide.materialId}
                className="rounded-[1.7rem] border border-emerald-900/10 bg-white/88 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-900/48">
                      {categoryLabel[guide.category]}
                    </p>
                    <h3 className="mt-2 text-xl font-semibold text-emerald-950">
                      {guide.materialTitle}
                    </h3>
                  </div>
                  <Sparkles className="h-5 w-5 text-amber-500" />
                </div>

                {guide.summary ? (
                  <div className="mt-4">
                    <p className="text-sm font-semibold text-emerald-950">
                      Summary
                    </p>
                    <div className="mt-3 grid gap-2">
                      {guide.summary.bullets.map((bullet) => (
                        <p
                          key={`${guide.materialId}-${bullet}`}
                          className="rounded-[1.1rem] border border-emerald-900/8 bg-emerald-50/55 px-4 py-3 text-sm leading-6 text-emerald-950/76"
                        >
                          {bullet}
                        </p>
                      ))}
                    </div>
                  </div>
                ) : null}

                {guide.notes ? (
                  <div className="mt-5 grid gap-3">
                    {guide.notes.sections.map((section) => (
                      <div
                        key={`${guide.materialId}-${section.title}`}
                        className="rounded-[1.2rem] border border-amber-200/70 bg-amber-50/75 p-4"
                      >
                        <p className="text-sm font-semibold text-amber-950">
                          {section.title}
                        </p>
                        <div className="mt-2 grid gap-2">
                          {section.bullets.map((bullet) => (
                            <p
                              key={`${guide.materialId}-${section.title}-${bullet}`}
                              className="text-sm leading-6 text-amber-950/78"
                            >
                              {bullet}
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </Panel>
      </div>

      <Panel
        eyebrow="Library"
        title="Your uploaded material"
        description="Everything stays local in this app's workspace: the original files, extracted text, flashcards, and review history."
        icon={<BookCopy className="h-6 w-6" />}
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dashboardData.materials.length === 0 ? (
            <div className="rounded-[1.8rem] border border-dashed border-emerald-900/16 bg-emerald-50/55 p-6 text-sm leading-6 text-emerald-950/72">
              No uploads yet. Start with your main textbook so future paper scans can
              map back to the right chapters and lines.
            </div>
          ) : null}

          {dashboardData.materials.map((material) => (
            <article
              key={material.id}
              className="rounded-[1.6rem] border border-emerald-900/10 bg-white/88 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-900/48">
                    {categoryLabel[material.category]}
                  </p>
                  <h3 className="mt-2 text-xl font-semibold text-emerald-950">
                    {material.title}
                  </h3>
                </div>
                {material.category === "textbook" ? (
                  <LibraryBig className="mt-1 h-5 w-5 text-emerald-700" />
                ) : material.category === "past-paper" ? (
                  <FileQuestion className="mt-1 h-5 w-5 text-amber-600" />
                ) : (
                  <ScanText className="mt-1 h-5 w-5 text-emerald-700" />
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-emerald-900/72">
                {material.subject ? (
                  <span className="rounded-full border border-emerald-900/12 bg-emerald-50 px-3 py-1">
                    {material.subject}
                  </span>
                ) : null}
                <span className="rounded-full border border-emerald-900/12 bg-white px-3 py-1">
                  {material.wordCount.toLocaleString()} words
                </span>
                <span className="rounded-full border border-emerald-900/12 bg-white px-3 py-1">
                  {formatDistanceToNow(new Date(material.createdAt), {
                    addSuffix: true,
                  })}
                </span>
              </div>

              <p className="mt-4 text-sm leading-6 text-emerald-950/72">
                {material.preview}
              </p>

              {material.fileName ? (
                <p className="mt-4 text-xs font-medium uppercase tracking-[0.22em] text-emerald-900/45">
                  Source file: {material.fileName}
                </p>
              ) : null}
            </article>
          ))}
        </div>

        {dashboardData.materials.length > 0 ? (
          <p className="mt-6 text-sm leading-6 text-emerald-950/62">
            Last refresh: {format(new Date(), "PPP p")}
          </p>
        ) : null}
      </Panel>
    </main>
  );
}
