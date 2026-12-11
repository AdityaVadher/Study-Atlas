import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AiGenerationWorkspace } from "@/components/ai-generation-workspace";
import { AiStudioTabs } from "@/components/ai-studio-tabs";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Flashcards",
  description: "Generate private Study Atlas flashcards from your source books and PDFs.",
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

  const { getCachedLibraryPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.aiFlashcards.libraryData", () => getCachedLibraryPageDataForUser(user.id));
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";

  return (
    <AppShell
      title="Generate flashcards."
      description="Create recall cards from one source at a time, with provider choice and token load kept away from study mode."
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
    >
      <AiStudioTabs />
      <AiGenerationWorkspace materials={data.materials} providers={data.llm.providers} defaultProvider={data.llm.provider} mode="flashcards" />
    </AppShell>
  );
}
