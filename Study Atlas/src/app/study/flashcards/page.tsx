import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { FlashcardsStudio } from "@/components/flashcards-studio";
import { StudyTabs } from "@/components/study-tabs";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Flashcards",
  description: "Review private Study Atlas flashcards and spaced recall queues.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function FlashcardsPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedFlashcardsPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.flashcards.totalData", () => getCachedFlashcardsPageDataForUser(user.id));
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";

  return (
    <AppShell
      title="Active recall gets its own room."
      description="Review what is due, create your own cards, and keep the card vault separate from reading mode."
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
    >
      <StudyTabs />
      <FlashcardsStudio data={data} />
    </AppShell>
  );
}
