import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Summaries",
  description: "Read private Study Atlas summaries and short study guides generated from your materials.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SummariesPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getSummariesPageDataForUser } = await import("@/lib/materials");
  const data = await getSummariesPageDataForUser(user.id);
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";

  return (
    <AppShell
      title="Short summaries for fast re-entry."
      description="Use this page when you need the high-level version first before diving into notes or flashcards."
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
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
