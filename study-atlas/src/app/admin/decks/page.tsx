import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { DeckAdmin } from "@/components/deck-admin";
import { getCurrentAdminUser } from "@/lib/admin";
import { listCourseSummaries } from "@/lib/official-decks";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Official decks",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DeckAdminPage() {
  // Non-admins get a plain 404 so the page doesn't advertise itself.
  if (!(await getCurrentAdminUser())) {
    notFound();
  }

  const courses = await listCourseSummaries();

  return (
    <AppShell
      title="Official decks"
      description="Upload and publish the flashcard decks every student studies from."
      badge="Admin"
    >
      <DeckAdmin courses={courses} />
    </AppShell>
  );
}
