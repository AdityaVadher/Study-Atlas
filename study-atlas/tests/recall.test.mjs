import { test } from "node:test";
import assert from "node:assert/strict";
import { recall } from "../src/lib/recall.ts";
test("IST midnight, repeat ratings, prior window and distinct coverage", () => {
  const now = Date.parse("2026-12-14T18:30Z");
  const cards = [
    {
      id: "1",
      deckTitle: "FR",
      state: 2,
      reps: 4,
      lapses: 1,
      dueAt: "2026-12-14T18:29Z",
    },
    { id: "2", deckTitle: "FR", state: 0, reps: 0, lapses: 0 },
  ];
  const rows = [0, 1, 7, 14].map((days, i) => ({
    card_id: "1",
    rating: i ? 3 : 1,
    reviewed_at: new Date(now - days * 86400000).toISOString(),
  }));
  const a = recall(cards, rows, now, 7);
  assert.deepEqual(
    [a.total, a.previous, a.seen, a.decks[0].miss, a.due[0]],
    [2, 1, 1, 1, 1],
  );
  assert.equal(a.days.at(-1).date, "2026-12-15");
  assert.deepEqual(a.states, [1, 0, 1, 0]);
});

import { solvedQuestion } from "../src/lib/reader-types.ts";
test("all linked cards are required and unmapped questions never count", () => {
  const solved = new Set(["a", "b"]);
  assert.equal(solvedQuestion({ cards: [] }, solved), false);
  assert.equal(solvedQuestion({ cards: ["a", "b"] }, solved), true);
  assert.equal(solvedQuestion({ cards: ["a", "c"] }, solved), false);
});

import { verifiedAnswers } from "../src/lib/evidence.ts";
test("answer rendering rejects fabricated quotes and invalid citations", () => {
  const sources = [
    {
      source_label: "Audit",
      href: "/study/notes",
      passage: "The engagement partner shall review the work.",
    },
  ];
  const actual = verifiedAnswers(sources, [
    { index: 1, quote: sources[0].passage },
    { index: 0, quote: "The partner may skip the review." },
    { index: 0, quote: sources[0].passage },
  ]);
  assert.deepEqual(actual, sources);
});
