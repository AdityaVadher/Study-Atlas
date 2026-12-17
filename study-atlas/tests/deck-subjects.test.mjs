import assert from "node:assert/strict";
import { test } from "node:test";
import { groupDecksBySubject } from "../src/lib/deck-subjects.ts";

const deck = (subject, name, total, seen, reviews, miss, lapses) => ({ subject, name, total, seen, reviews, miss, lapses });

test("decks roll up to subjects in paper order with summed, review-weighted metrics", () => {
  const groups = groupDecksBySubject([
    deck("IBS", "IBS · Case", 5, 1, 0, 0, 0),
    deck("FR", "FR · Leases", 10, 6, 10, 5, 2),
    deck("AFM", "AFM · Options", 20, 20, 2, 0, 1),
    deck("FR", "FR · Ind AS 115", 30, 24, 90, 9, 4),
    deck(null, "Revision", 3, 3, 4, 1, 0),
  ]);
  assert.deepEqual(groups.map(g => g.code), ["AFM", "FR", "IBS", "Other decks"]);
  const fr = groups[1];
  assert.deepEqual([fr.total, fr.seen, fr.reviews, fr.miss, fr.lapses], [40, 30, 100, 14, 6]);
  // Weighted: (100 - 14) / 100, not the mean of 50% and 90%.
  assert.equal(Math.round(((fr.reviews - fr.miss) * 100) / fr.reviews), 86);
  assert.deepEqual(fr.decks.map(d => d.name), ["FR · Leases", "FR · Ind AS 115"]);
  assert.equal(groups[1].icon, "book-open");
  assert.equal(groups[3].icon, null);
});

test("no decks gives no groups", () => assert.deepEqual(groupDecksBySubject([]), []));
