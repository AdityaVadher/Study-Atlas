import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { CourseTabs } from "@/components/study-tabs";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Past Year Mapping",
  description: "Map past-year questions and question banks against the Study Atlas book database.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PastYearMappingPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedLibraryPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.pastPapers.libraryData", () => getCachedLibraryPageDataForUser(user.id));
  const examFiles = data.materials.filter((material) => material.category !== "textbook");

  return (
    <AppShell title="Past Year Mapping" description="Connect repeated exam themes back to your source books and notes.">
      <CourseTabs />

      <section className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <article className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[color:var(--muted)]">Exam sources</p>
          <p className="mt-4 text-6xl font-black leading-none tracking-[-0.08em]">{examFiles.length}</p>
          <p className="mt-2 text-sm font-semibold text-[color:var(--muted)]">Past papers and question banks in the database.</p>
          <Link href="/study/files" className="no-control-motion mt-5 inline-flex rounded-full bg-black px-5 py-3 text-sm font-black text-white dark:bg-white dark:text-black">
            Add Sources
          </Link>
        </article>

        <article className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-black tracking-[-0.05em]">Repeated Topic Signals</h2>
            <span className="rounded-full border border-[color:var(--border-soft)] px-3 py-1.5 text-xs font-black text-[color:var(--muted)]">
              {data.topicInsights.length} topics
            </span>
          </div>
          <div className="mt-5 grid gap-3">
            {data.topicInsights.length === 0 ? (
              <p className="rounded-[1rem] border border-dashed border-[color:var(--border-strong)] p-4 text-sm font-semibold text-[color:var(--muted)]">
                Upload past papers or question banks in Files to start mapping repeated themes.
              </p>
            ) : null}
            {data.topicInsights.map((topic) => (
              <article key={topic.topic} className="rounded-[1rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-black">{topic.topic}</h3>
                  <span className="rounded-full bg-black px-3 py-1 text-xs font-black text-white dark:bg-white dark:text-black">{topic.frequency}</span>
                </div>
                <p className="mt-2 text-sm font-semibold leading-6 text-[color:var(--muted)]">{topic.sampleQuestions.join(" • ")}</p>
              </article>
            ))}
          </div>
        </article>
      </section>
    </AppShell>
  );
}
