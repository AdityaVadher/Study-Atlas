import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planSchema,
  planStart,
  upcomingRevision,
  revisionSubject,
  todayInIndia,
  daysBetween,
} from "../src/lib/study-plan.ts";

const plan = {
  course: "CA Final",
  group: "Group 1",
  subjects: ["FR", "AFM", "Audit"],
  days: [0, 3],
  start: "2026-12-15",
  examDate: "2027-01-04",
};
test("rotation skips unscheduled days and stops on exam day", () => {
  assert.equal(revisionSubject(plan, "2026-12-14"), null);
  assert.equal(upcomingRevision(plan, "2026-12-15").date, "2026-12-17");
  assert.equal(revisionSubject(plan, "2026-12-17"), "FR");
  assert.equal(revisionSubject(plan, "2026-12-21"), "AFM");
  assert.equal(revisionSubject(plan, "2026-12-24"), "Audit");
  assert.equal(revisionSubject(plan, "2026-12-28"), "FR");
  assert.equal(upcomingRevision(plan, plan.examDate), null);
  assert.equal(
    planStart({ ...plan, start: "2026-12-19" }, plan, "2026-12-19"),
    plan.start,
  );
  assert.equal(
    planStart({ ...plan, days: [0] }, plan, "2026-12-19"),
    "2026-12-19",
  );
});
test("exam countdown advances at Indian midnight", () => {
  assert.equal(todayInIndia(Date.parse("2026-12-14T18:30:00Z")), "2026-12-15");
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
});
test("plans require valid groups, subjects, dates and revision days", () => {
  assert(planSchema.safeParse(plan).success);
  for (const patch of [
    { group: null },
    { subjects: [] },
    { subjects: ["FR", "fr"] },
    { days: [7] },
    { days: [] },
    { days: [0, 0] },
    { examDate: "2027-02-30" },
    { examDate: "2025-05-01" },
  ]) {
    assert.equal(planSchema.safeParse({ ...plan, ...patch }).success, false);
  }
});
