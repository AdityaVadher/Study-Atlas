import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { LibraryActions } from "@/components/library-actions";
import { StudyTabs } from "@/components/study-tabs";
import { UploadForm } from "@/components/upload-form";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Library",
  description: "Manage private textbooks, past papers, PDFs, folders, and uploaded study material.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function LibraryPage({
  searchParams,
}: {
  searchParams?: Promise<{ search?: string }>;
}) {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCourseSubjectsForUser, getCachedLibraryPageDataForUser } = await import("@/lib/materials");
  const [data, courseSubjects] = await Promise.all([
    timed("page.library.totalData", () => getCachedLibraryPageDataForUser(user.id)),
    timed("page.library.courseSubjects", () => getCourseSubjectsForUser(user.id)),
  ]);
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";
  const params = await searchParams;
  const searchQuery = params?.search?.trim().toLowerCase() ?? "";
  const visibleMaterials = searchQuery
    ? data.materials.filter((material) =>
        [
          material.title,
          material.subject,
          material.category,
          material.folderName,
          material.fileName,
          material.preview,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(searchQuery),
      )
    : data.materials;
  const groupedMaterials = visibleMaterials.reduce<Record<string, typeof data.materials>>(
    (groups, material) => {
      const key = material.folderName ?? "Unfiled";
      groups[key] = groups[key] ? [...groups[key], material] : [material];
      return groups;
    },
    {},
  );

  return (
    <AppShell
      title="Book database and exam intelligence."
      description="Keep your source material in one place and let the app surface which topics deserve a second look."
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
    >
      <StudyTabs />
      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
          <h3 className="text-2xl font-semibold">Add to the database</h3>
          <div className="mt-5">
            <UploadForm />
          </div>
        </section>

        <section className="rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
          <h3 className="text-2xl font-semibold">Important topics from papers</h3>
          <div className="mt-5 grid gap-4">
            {data.topicInsights.length === 0 ? (
              <p className="rounded-[1.5rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-4 text-sm text-[color:var(--muted)]">
                Add at least one textbook and one exam source to build topic mapping.
              </p>
            ) : null}
            {data.topicInsights.map((topic) => (
              <article
                key={topic.topic}
                className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <h4 className="text-lg font-semibold">{topic.topic}</h4>
                  <span className="rounded-full border border-[color:var(--border-soft)] px-3 py-1 text-xs text-[color:var(--muted)]">
                    {topic.frequency} mentions
                  </span>
                </div>
                <p className="mt-2 text-sm text-[color:var(--foreground-soft)]">
                  {topic.sampleQuestions.join(" • ")}
                </p>
              </article>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-2xl font-semibold">All material</h3>
            {searchQuery ? (
              <p className="mt-1 text-sm font-semibold text-[color:var(--muted)]">
                Showing {visibleMaterials.length} result{visibleMaterials.length === 1 ? "" : "s"} for “{params?.search}”.
              </p>
            ) : null}
          </div>
          {searchQuery ? (
            <a
              href="/study/files"
              className="no-control-motion rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm font-bold"
            >
              Clear search
            </a>
          ) : null}
        </div>
        <div className="mt-5 grid gap-6">
          {visibleMaterials.length === 0 ? (
            <p className="rounded-[1.5rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-4 text-sm text-[color:var(--muted)]">
              No files, notes, or source material matched that search.
            </p>
          ) : null}
          {Object.entries(groupedMaterials).map(([folderName, materials]) => (
            <div key={folderName} className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-lg font-semibold">{folderName}</h4>
                <span className="rounded-full border border-[color:var(--border-soft)] px-3 py-1 text-xs text-[color:var(--muted)]">
                  {materials.length} item{materials.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {materials.map((material) => (
                  <article
                    key={material.id}
                    className="rounded-[1.2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--muted)]">
                      {material.category}
                    </p>
                    <h5 className="mt-2 text-xl font-semibold">{material.title}</h5>
                    <p className="mt-2 text-sm text-[color:var(--foreground-soft)]">
                      {material.preview}
                    </p>
                    <p className="mt-4 text-xs text-[color:var(--muted)]">
                      {material.wordCount} words
                    </p>
                    <LibraryActions materialId={material.id} />
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[color:var(--muted)]">
              Chapter grading
            </p>
            <h3 className="mt-2 text-2xl font-semibold">Difficulty flags from Course Track</h3>
          </div>
          <span className="rounded-full border border-[color:var(--border-soft)] px-3 py-1 text-xs text-[color:var(--muted)]">
            Easy · Medium · Difficult
          </span>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {courseSubjects.length === 0 ? (
            <p className="rounded-[1.5rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-4 text-sm text-[color:var(--muted)]">
              Add subjects and chapters in Course Track to see difficulty flags here.
            </p>
          ) : null}
          {courseSubjects.map((subject) => (
            <article key={subject.id} className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <h4 className="text-lg font-semibold">{subject.name}</h4>
              <div className="mt-3 grid gap-2">
                {subject.chapters.map((chapter) => (
                  <div key={chapter.id} className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2">
                    <span className="min-w-0 truncate text-sm font-semibold">{chapter.title}</span>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] ${
                        chapter.difficulty === "easy"
                          ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-700 dark:text-emerald-200"
                          : chapter.difficulty === "difficult"
                            ? "border-rose-400/40 bg-rose-400/15 text-rose-700 dark:text-rose-200"
                            : "border-amber-400/40 bg-amber-400/15 text-amber-700 dark:text-amber-200"
                      }`}
                    >
                      {chapter.difficulty}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
