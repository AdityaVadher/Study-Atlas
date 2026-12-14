import { redirect } from "next/navigation";

// AI flashcard generation was removed; flashcards now come from official decks and the student's own cards.
export default function AiFlashcardsRedirect() {
  redirect("/study/flashcards");
}
