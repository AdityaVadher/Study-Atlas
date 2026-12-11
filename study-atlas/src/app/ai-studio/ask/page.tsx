import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AiStudioTabs } from "@/components/ai-studio-tabs";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ask Library",
  description: "Ask questions against the Study Atlas book database and generated study material.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AskLibraryPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedLibraryPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.aiAsk.libraryData", () => getCachedLibraryPageDataForUser(user.id));

  return (
    <AppShell title="Ask Library" description="Notebook-style Q&A over your books, PDFs, notes, and generated study guides.">
      <AiStudioTabs />

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <article className="rounded-[1.65rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
          <h2 className="text-2xl font-black tracking-[-0.06em]">Library Q&A</h2>
          <form className="mt-5 grid gap-3">
            <textarea
              name="question"
              rows={8}
              placeholder="Ask a question from your book database..."
              className="resize-y rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4 text-base font-semibold"
            />
            <button type="button" className="no-control-motion rounded-full bg-black px-5 py-3 text-sm font-black text-white dark:bg-white dark:text-black">
              Ask Library
            </button>
          </form>
        </article>

        <article className="rounded-[1.65rem] bg-black p-5 text-white">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-white/45">Sources</p>
          <p className="mt-4 text-6xl font-black leading-none tracking-[-0.08em]">{data.materials.length}</p>
          <p className="mt-2 text-sm font-bold text-white/55">Books, notes, PDFs, and exam material available for retrieval.</p>
          <div className="mt-5 grid gap-2">
            {data.materials.slice(0, 5).map((material) => (
              <div key={material.id} className="rounded-[1rem] border border-white/10 bg-white/[0.06] p-3">
                <p className="line-clamp-1 text-sm font-black">{material.title}</p>
                <p className="mt-1 text-xs font-bold text-white/45">{material.category}</p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </AppShell>
  );
}
