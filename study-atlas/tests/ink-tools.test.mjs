import { test } from "node:test";
import assert from "node:assert/strict";
import { hitStroke, paint } from "../src/lib/ink-tools.ts";
import { sameInk, combineInk } from "../src/lib/ink-draft.ts";
const original = {
  tool: "Pen",
  points: [
    [0, 0],
    [1, 1],
  ],
};
test("legacy marks retain their original styles", () => {
  assert.deepEqual(paint(original), {
    stroke: "#003e91",
    strokeWidth: 2.4,
    opacity: 1,
  });
  assert.deepEqual(paint({ tool: "Highlight" }), {
    stroke: "#ffdc00",
    strokeWidth: 20,
    opacity: 0.38,
  });
});
test("eraser hits segments and dots in screen space, preferring the top layer", () => {
  const dot = { ...original, points: [[0.5, 0.5]] };
  assert.equal(hitStroke([original, dot], 500, 300, 1000, 600), 1);
  assert.equal(hitStroke([original, dot], 250, 150, 1000, 600), 0);
  assert.equal(hitStroke([original, dot], 200, 550, 1000, 600), -1);
});
test("different styles are distinct and an erasure cannot silently overwrite cloud edits", () => {
  const red = { ...original, colour: "#e13853" };
  assert.equal(sameInk([original], [red]), false);
  assert.equal(sameInk([red], [{ ...red, width: 5 }]), false);
  const base = { value: [original], revision: "a" };
  assert.equal(
    combineInk({ base, value: [] }, { value: [original, red], revision: "b" }),
    null,
  );
});
test("custom widths and colours are stored on the stroke independently of presets", () => {
  const line = { ...original, colour: "#3188df", width: 3.7 };
  assert.deepEqual(paint(line), {
    stroke: "#3188df",
    strokeWidth: 3.7,
    opacity: 1,
  });
});
