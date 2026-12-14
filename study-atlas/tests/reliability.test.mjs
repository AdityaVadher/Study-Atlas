import { test } from "node:test";
import assert from "node:assert/strict";
import { initialClock, remaining, advance } from "../src/lib/focus-clock.ts";
import { combineInk } from "../src/lib/ink-draft.ts";

const deadline = Date.parse("2026-12-14T18:29:59Z");
const running = { ...initialClock, deadline, sessionId: crypto.randomUUID() };
test("sleep across IST midnight preserves one completion and the original date", () => {
  assert.equal(remaining(running, deadline - 999), 1);
  const restored = advance(running, deadline + 3600000, true);
  assert.equal(restored.pending.length, 1);
  assert.equal(restored.pending[0].completedAt, new Date(deadline).toISOString());
  assert.equal(restored.pending[0].sessionId, running.sessionId);
  assert.equal(restored.deadline, null);
  assert.equal(advance(restored, deadline + 7200000, true), restored);
});

test("break catches up without counting another session", () => {
  const pause = advance(running, deadline + 10000, true);
  assert.equal(remaining(pause, deadline + 10000), 290);
  assert.equal(advance(pause, pause.deadline, false).deadline, null);
  const next = advance(pause, pause.deadline, true);
  assert.notEqual(next.sessionId, running.sessionId);
  assert.equal(next.pending.length, 1);
  assert.equal(next.mode, "focus");
});

test("combine concurrent additions, deduplicate a replay, and flag conflicting undo", () => {
  const pen = x => ({ tool: "Pen", points: [[x, 0.4]] });
  const base = { revision: "a", value: [pen(0.1)] };
  const draft = { base, value: [...base.value, pen(0.2)] };
  const cloud = { revision: "b", value: [...base.value, pen(0.3)] };
  assert.deepEqual(combineInk(draft, cloud), [...cloud.value, pen(0.2)]);
  assert.deepEqual(combineInk(draft, { ...cloud, value: draft.value }), draft.value);
  assert.equal(combineInk({ base, value: [] }, cloud), null);
  assert.equal(combineInk(draft, { ...cloud, value: [] }), null);
});
