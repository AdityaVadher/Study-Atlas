import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AiGenerationWorkspace } from "@/components/ai-generation-workspace";
import { AiStudioTabs } from "@/components/ai-studio-tabs";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Notes",
  description: "Generate private Study Atlas notes from your source books and PDFs.",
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

  const { getCachedLibraryPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.aiNotes.libraryData", () => getCachedLibraryPageDataForUser(user.id));
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";

  return (
    <AppShell
      title="Generate notes."
      description="Choose a source, choose the AI engine, and create notes without opening the reading workspace."
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
    >
      <AiStudioTabs />
      <AiGenerationWorkspace materials={data.materials} providers={data.llm.providers} defaultProvider={data.llm.provider} mode="notes" />
    </AppShell>
  );
}
