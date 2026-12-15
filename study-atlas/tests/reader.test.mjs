import test from "node:test";
import assert from "node:assert/strict";
import { solvedQuestion } from "../src/lib/reader-types.ts";

test("paper questions need all linked cards and ignore unrelated cards", () => {
  const question = { label: "Q1", page: 2, top: 0.2, cards: ["a", "b"] };
  assert.equal(solvedQuestion(question, new Set(["a", "other"])), false);
  assert.equal(solvedQuestion(question, new Set(["b", "a"])), true);
  assert.equal(solvedQuestion({ ...question, cards: [] }, new Set(["a"])), false);
});
