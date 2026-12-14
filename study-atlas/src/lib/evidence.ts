export type Passage = {
  source_label: string;
  href: string | null;
  passage: string;
};

// Never render generated prose or model-supplied URLs.
export function verifiedAnswers(
  sources: Passage[],
  choices: { index: number; quote: string }[],
) {
  const used = new Set<string>();
  return choices
    .flatMap(({ index, quote }) => {
      const source = sources[index];
      if (
        !source ||
        quote.trim().length < 5 ||
        !source.passage.includes(quote) ||
        used.has(quote)
      )
        return [];
      used.add(quote);
      return [{ ...source, passage: quote }];
    })
    .slice(0, 3);
}
