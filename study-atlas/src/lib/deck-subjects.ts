import { studySubjectOptions, type StudySubject } from "./study-subjects.ts";

export type DeckStat = {
  name: string;
  subject?: string | null;
  total: number;
  seen: number;
  reviews: number;
  miss: number;
  lapses: number;
};

export type SubjectDeckGroup = {
  key: string;
  /** Short label, for example "FR". Falls back to "Other decks". */
  code: string;
  name: string;
  icon: string | null;
  total: number;
  seen: number;
  reviews: number;
  miss: number;
  lapses: number;
  decks: DeckStat[];
};

const other = "other";

/**
 * Roll chapter decks up to one group per subject. Papers follow the CA Final
 * order; chapters keep the order they arrive in (already sorted by Again).
 * Recall is derived from summed reviews, so it is weighted by review count.
 */
export function groupDecksBySubject(decks: DeckStat[]): SubjectDeckGroup[] {
  const codes = [...new Set(decks.map(d => d.subject?.trim()).filter((s): s is string => !!s))];
  const options = new Map<string, StudySubject>(studySubjectOptions([], codes).map(o => [o.key, o]));
  const groups = new Map<string, SubjectDeckGroup>();
  const keyOf = (code: string) => studySubjectOptions([], [code])[0]?.key ?? other;
  for (const deck of decks) {
    const code = deck.subject?.trim();
    const key = code ? keyOf(code) : other;
    const option = options.get(key);
    const group = groups.get(key) ?? {
      key,
      code: option?.code ?? "Other decks",
      name: option?.name ?? "Other decks",
      icon: option?.icon ?? null,
      total: 0, seen: 0, reviews: 0, miss: 0, lapses: 0, decks: [],
    };
    group.total += deck.total;
    group.seen += deck.seen;
    group.reviews += deck.reviews;
    group.miss += deck.miss;
    group.lapses += deck.lapses;
    group.decks.push(deck);
    groups.set(key, group);
  }
  const order = [...options.keys()];
  const rank = (key: string) => (key === other ? order.length : order.indexOf(key));
  return [...groups.values()].sort((a, b) => rank(a.key) - rank(b.key));
}
