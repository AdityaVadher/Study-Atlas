import { test } from "node:test";
import assert from "node:assert/strict";
import { initialClock, remaining, advance, confirmEnd, cancelEnd, finish, reset } from "../src/lib/focus-clock.ts";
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

test("completion waits for an explicit break and keeps the next preset separate", () => {
  const done = advance({...running,next:{focusMinutes:50,breakMinutes:10}},deadline+10000);
  assert.equal(done.result.focusMinutes,25);
  assert.equal(done.deadline,null);
  assert.equal(reset(done).secondsLeft,3000);
  const paused = {...running,mode:"break",deadline:deadline+300000};
  assert.equal(advance(paused,deadline+300001).deadline,null);
});
test("early stop saves only whole minutes to the linked task",()=>{
 const task={id:"a",date:"2026-12-14"};
 assert.equal(finish({...running,task},deadline-1441000).pending.length,0);
 const done=finish({...running,task},deadline-1439000);
 assert.equal(done.pending[0].focusMinutes,1);
 assert.deepEqual(done.pending[0].task,task);
 assert.equal(finish(done,deadline),done);
});

test("cancel keeps linked sessions running or paused and excludes confirmation time", () => {
  const task = { id: "task", date: "2026-12-14" };
  const prompt = confirmEnd({ ...running, task }, deadline - 91056);
  assert.equal(advance(prompt, deadline + 100000), prompt);
  const resumed = cancelEnd(JSON.parse(JSON.stringify(prompt)), deadline + 100000);
  assert.equal(resumed.deadline, deadline + 191056);
  assert.equal(resumed.pending.length, 0);
  assert.equal(resumed.sessionId, running.sessionId);
  assert.deepEqual(resumed.task, task);
  assert.equal(cancelEnd(resumed, deadline + 400000), resumed);

  const paused = { ...running, deadline: null, secondsLeft: 30 };
  const restored = cancelEnd(confirmEnd(paused, deadline), deadline + 20000);
  assert.equal(restored.deadline, null);
  assert.equal(restored.secondsLeft, 30);
  assert.equal(restored.pending.length, 0);
  const ended = confirmEnd(running, deadline + 10);
  assert.equal(ended.pending.length, 1);
  assert.equal(cancelEnd(ended, deadline + 20), ended);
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
