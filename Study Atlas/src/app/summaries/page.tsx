import { AppShell } from "@/components/app-shell";
import { getSummariesPageData } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default function SummariesPage() {
  const data = getSummariesPageData();

  return (
    <AppShell
      title="Short summaries for fast re-entry."
      description="Use this page when you need the high-level version first before diving into notes or flashcards."
      badge={data.llm.connected ? `Gemini ready · ${data.llm.model}` : "Local mode"}
    >
      <div className="grid gap-6 md:grid-cols-2">
        {data.guides.map((guide) => (
          <section
            key={guide.materialId}
            className="rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--muted)]">
              {guide.category}
            </p>
            <h3 className="mt-2 text-2xl font-semibold">{guide.materialTitle}</h3>
            <div className="mt-5 grid gap-3">
              {guide.summary?.bullets.map((bullet) => (
                <p
                  key={bullet}
                  className="rounded-[1.4rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm leading-6 text-[color:var(--foreground-soft)]"
                >
                  {bullet}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
