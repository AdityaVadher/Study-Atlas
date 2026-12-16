import assert from "node:assert/strict";
import test from "node:test";

import { plainText, subjectRows, toCsv } from "../scripts/ca-final-deck.mjs";

test("plain text drops emphasis and flattens tables", () => {
  const text = "**Phase I** applies.\n| Year | Rule |\n|---|:---:|\n| 2016 | **Listed** |\n- bullet";
  assert.equal(plainText(text), "Phase I applies.\nYear · Rule\n2016 · Listed\n- bullet");
});

test("subject rows keep card IDs, chapter titles and the module page", () => {
  const subject = { code: "FR", name: "Financial Reporting" };
  const data = {
    chapters: [{ n: 1, title: "Introduction" }],
    cards: [{ id: "fr-c01-001", ch: 1, t: "Roadmap", q: "Explain?", a: "**Yes**", al: "Detail", src: [], k: "concept" }],
  };
  const book = { "fr-c01-001": [{ s: "ICAI Study Material Paper 1 Ch 1", pp: [19, 20], pl: ["1.19", "1.20"] }] };
  const [row] = subjectRows(subject, data, book);

  assert.equal(row.cardKey, "fr-c01-001");
  assert.equal(row.chapterNumber, "1");
  assert.equal(row.chapterTitle, "Introduction");
  assert.equal(row.answer, "Yes");
  assert.equal(row.sourcePage, 19);
  assert.equal(row.explanation, "Detail\n\nSource: ICAI Study Material Paper 1 Ch 1, p. 1.19");
  assert.match(toCsv([row]), /^subject_code,.*\nFR,Financial Reporting,1,Introduction,fr-c01-001,Roadmap,Explain\?,Yes,"Detail\n\nSource: ICAI Study Material Paper 1 Ch 1, p\. 1\.19",19\n$/);
});

test("a card with an unknown chapter is rejected", () => {
  const data = { chapters: [], cards: [{ id: "x", ch: 9, q: "q", a: "a" }] };
  assert.throws(() => subjectRows({ code: "FR", name: "FR" }, data), /chapter 9/);
});
