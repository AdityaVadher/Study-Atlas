/** Pure MCQ marking, kept free of server imports so tests and client components can share it. */

/** ICAI sometimes accepts several options ("a/c") or awarded marks to every candidate ("none"). */
export function isCorrectOption(correct: string | null, chosen: string): boolean {
  if (!correct) return false;
  const key = correct.trim().toLowerCase();
  if (key === "none") return true;
  const pick = chosen.trim().toLowerCase();
  if (!pick) return false;
  return key.split(/[\/,\s]+/).filter(Boolean).includes(pick);
}

/** True when ICAI gave marks for any answer, so the UI should say so rather than name an option. */
export function isAnyAnswerAccepted(correct: string | null): boolean {
  return correct?.trim().toLowerCase() === "none";
}

/** Accepted option letters, empty for "none" or missing. */
export function acceptedOptions(correct: string | null): string[] {
  if (!correct || isAnyAnswerAccepted(correct)) return [];
  return correct.trim().toLowerCase().split(/[\/,\s]+/).filter(Boolean);
}
