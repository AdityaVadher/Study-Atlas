import type { StudyCardRecord } from "./types";

type Review = { card_id: string; rating: number; reviewed_at: string };
const day = 86400000;
function localDay(time: number) {
  return Math.floor((time + 330 * 60000) / day);
}

export function recall(
  cards: StudyCardRecord[],
  logs: Review[],
  now: number,
  span: number,
) {
  const today = localDay(now);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const decks = new Map<
    string,
    {
      name: string;
      subject: string | null;
      total: number;
      seen: number;
      reviews: number;
      miss: number;
      lapses: number;
    }
  >();
  const key = (c: StudyCardRecord) =>
    c.chapterId ?? c.materialId ?? c.deckTitle;
  const states = [0, 0, 0, 0];
  const due = Array<number>(7).fill(0);
  for (const c of cards) {
    const id = key(c);
    const d = decks.get(id) ?? {
      // Personal decks often share titles ("Revision"); prefix the subject.
      name: c.subjectCode && !c.deckTitle.startsWith(c.subjectCode)
        ? c.subjectCode + " · " + c.deckTitle
        : c.deckTitle,
      subject: c.subjectCode ?? null,
      total: 0,
      seen: 0,
      reviews: 0,
      miss: 0,
      lapses: 0,
    };
    d.total++;
    d.seen += Number(c.reps > 0);
    d.lapses += c.lapses;
    decks.set(id, d);
    states[c.state]++;
    const offset = localDay(Date.parse(c.dueAt)) - today;
    if (c.reps && offset < 7) due[Math.max(offset, 0)]++;
  }
  const days = Array.from({ length: span }, (_, i) => ({
    date: new Date((today - span + i + 1) * day).toISOString().slice(0, 10),
    total: 0,
    miss: 0,
  }));
  const ratings = [0, 0, 0, 0];
  let previous = 0,
    previousMiss = 0;
  for (const log of logs) {
    const c = byId.get(log.card_id);
    const ago = today - localDay(Date.parse(log.reviewed_at));
    if (!c || ago < 0 || ago >= span * 2) continue;
    const miss = Number(log.rating === 1);
    if (ago >= span) {
      previous++;
      previousMiss += miss;
      continue;
    }
    const d = decks.get(key(c))!;
    d.reviews++;
    d.miss += miss;
    const current = days[span - 1 - ago];
    current.total++;
    current.miss += miss;
    ratings[log.rating - 1]++;
  }
  const total = ratings.reduce((a, b) => a + b, 0);
  return {
    days,
    ratings,
    due,
    total,
    states,
    previous,
    previousMiss,
    seen: cards.filter((c) => c.reps > 0).length,
    decks: [...decks.values()].sort(
      (a, b) =>
        b.miss - a.miss || b.lapses - a.lapses || a.name.localeCompare(b.name),
    ),
  };
}
