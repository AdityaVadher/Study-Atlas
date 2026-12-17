import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptedOptions, isCorrectOption } from "../src/lib/exam-answer.ts";

test("single, multiple and no-single-answer options are marked correctly", () => {
  assert.equal(isCorrectOption("a", "a"), true);
  assert.equal(isCorrectOption("a", "b"), false);
  assert.equal(isCorrectOption("A", "a"), true);
  assert.equal(isCorrectOption("a/c", "c"), true);
  assert.equal(isCorrectOption("a/c", "b"), false);
  assert.equal(isCorrectOption("none", "d"), true);
  assert.equal(isCorrectOption(null, "a"), false);
  assert.equal(isCorrectOption("a", ""), false);
  assert.deepEqual(acceptedOptions("a/c"), ["a", "c"]);
  assert.deepEqual(acceptedOptions("none"), []);
});
