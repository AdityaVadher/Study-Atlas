import test from "node:test";
import assert from "node:assert/strict";
import { plannerDays, subjectTimeRows } from "../src/lib/planner.ts";

test("only today's plan includes overdue work and keeps the full source list for updates", () => {
  const days = [
    {
      date: "2026-11-30",
      tasks: [
        { id: "a", text: "Tax" },
        { id: "b", completed: true },
      ],
    },
    { date: "2026-12-03", tasks: [{ id: "c", text: "Tax" }] },
  ];
  const today = "2026-12-02";
  const [source] = plannerDays(days, today, today);
  assert.deepEqual(source.openIds, ["a"]);
  assert.equal(source.tasks.length, 2);
  assert.deepEqual(plannerDays(days, "2026-12-03", today), [days[1]]);
  assert.equal(days.length, 2);
});

test("a completed legacy copy does not reopen the original", () => {
  const days = [
    { date: "2026-12-01", tasks: [{ id: "a", text: "Law" }] },
    {
      date: "2026-12-02",
      tasks: [
        {
          id: "b",
          text: "Law",
          carriedFromDate: "2026-12-01",
          completed: true,
        },
      ],
    },
  ];
  assert.deepEqual(plannerDays(days, "2026-12-04", "2026-12-04"), []);
});

test("attribute each block once and retain unmatched minutes", () => {
  const subjects = [
    "Tax",
    "Direct Tax",
    "Indirect Tax",
    "FR",
    "Law",
    "ABC",
    "A+B",
  ];
  const result = subjectTimeRows(
    subjects,
    ["Indirect Tax chapter 1", "Direct tax", "A+B chapter", "Friday", ""].map(
      (intention) => ({ intention, focusMinutes: 25 }),
    ),
  );
  assert.equal(result.length, 8);
  assert.deepEqual(
    result.filter((r) => r.minutes).map((r) => r.name),
    ["Unassigned", "Direct Tax", "Indirect Tax", "A+B"],
  );
  assert.equal(
    result.reduce((total, r) => total + r.minutes, 0),
    125,
  );
});
