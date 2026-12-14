import {sourceLinks} from "@/lib/reader";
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

  return (
    <AppShell
      title="Active recall gets its own room."
      description="Review what is due, work through new cards from your decks, and keep your own cards alongside them."
      badge={`${data.counts.dueReviews + data.counts.newAvailable} to study today`}
    >
      <StudyTabs />
      <FlashcardsStudio links={await sourceLinks(user.id)} data={data} />
    </AppShell>
  );
}
