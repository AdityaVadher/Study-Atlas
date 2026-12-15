import { test } from "node:test";
import assert from "node:assert/strict";
import { eraseSweep, hitStroke, paint } from "../src/lib/ink-tools.ts";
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

test("a fast eraser sweep crosses sparse lines and dots without touching distant ink", () => {
  const dot = { ...original, points: [[0.5, 0.3]] };
  const far = { ...original, points: [[0.8, 0.3]] };
  const lines = [original, dot, far];
  assert.deepEqual(eraseSweep(lines, [500, 0], [500, 600], 1000, 600, "Stroke"), [far]);
  assert.equal(eraseSweep(lines, [0, 590], [10, 590], 1000, 600, "Precision"), lines);
  assert.deepEqual(eraseSweep([dot], [500, 180], [500, 180], 1000, 600, "Precision"), []);
});

test("precision cuts interpolate endpoints in screen space and preserve style and order", () => {
  const line = { tool: "Highlight", width: 10, colour: "#fabc00", points: [[0, 0.5], [1, 0.5]] };
  const pieces = eraseSweep([line], [500, 50], [500, 450], 1000, 500, "Precision");
  assert.deepEqual(pieces, [
    { ...line, points: [[0, 0.5], [0.49, 0.5]] },
    { ...line, points: [[0.51, 0.5], [1, 0.5]] },
  ]);
  assert.equal(line.points.length, 2);
  const dense = { ...line, points: [[0, 0.5], [0.498, 0.5], [0.5, 0.5], [1, 0.5]] };
  assert.deepEqual(eraseSweep([dense], [500, 250], [500, 250], 1000, 500, "Precision"), pieces);
});

import { enclosed, transform } from "../src/lib/ink-selection.ts";
test("lasso moves only enclosed marks and constrains groups without changing legacy styles", () => {
  const dot = { ...original, points: [[.2,.3],[.2,.3]] };
  const line = { ...original, points: [[.3,.4],[.5,.5]], width: 2 };
  const lines = [original,dot,line];
  const ids = enclosed(lines, [[.1,.1],[.6,.1],[.6,.6],[.1,.6]]);
  assert.deepEqual(ids,[1,2]);
  const moved = transform(lines,ids,1,-1);
  assert.equal(moved[0],original);
  assert.equal(moved[1].points[0][1],0);
  assert.equal(moved[2].points[1][0],1);
  assert.equal(moved[2].width,2);
  assert.deepEqual(dot.points[0],[.2,.3]);
});

import { pressureWidth, shapePoints, smoothInk } from "../src/lib/ink-tools.ts";
test("pressure adjusts pen width and smoothing preserves endpoints and corners", () => {
  assert.equal(pressureWidth(.5,.01),.5);
  assert.equal(pressureWidth(2,.5),2);
  assert.ok(pressureWidth(2,.9)>pressureWidth(2,.1));
  const points = [[0,0],[.2,.1],[.4,0],[.4,.5]];
  assert.deepEqual(smoothInk(points), [[0,0],[.2,.05],[.4,0],[.4,.5]]);
});
test("shape outlines stay inside the drag area and closed shapes join", () => {
  const a = [.8,.9], b = [.1,.2];
  assert.deepEqual(shapePoints("Line",a,b), [a,b]);
  for (const name of ["Rectangle","Ellipse"]) {
    const shape = shapePoints(name,a,b);
    assert.deepEqual(shape[0],shape.at(-1));
    assert.ok(shape.every(([x,y]) => x>=.09999 && y>=.19999 && x<=.8 && y<=.9));
  }
});
