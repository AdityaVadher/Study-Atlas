import { AppShell } from "@/components/app-shell";
import { FlashcardsStudio } from "@/components/flashcards-studio";
import { getFlashcardsPageData } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default function FlashcardsPage() {
  const data = getFlashcardsPageData();

  return (
    <AppShell
      title="Active recall gets its own room."
      description="Review what is due, create your own cards, and keep the card vault separate from reading mode."
      badge={data.llm.connected ? `Gemini ready · ${data.llm.model}` : "Local mode"}
    >
      <FlashcardsStudio data={data} />
    </AppShell>
  );
}
