import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, initialClock } from "../src/lib/focus-clock.ts";
import {
  aggregateStudyTime,
  formatStudied,
  istWeekStart,
  resolveFocusSubject,
  sessionSubject,
  trackSubjectOptions,
} from "../src/lib/study-time.ts";

const options = trackSubjectOptions(["Advanced Financial Management", "Financial Reporting", "Film"]);

test("a finished focus block keeps the paper it started on", () => {
  const running = { ...initialClock, sessionId: "s", deadline: 1000, paperSubject: "fr", intention: "Leases" };
  assert.equal(advance(running, 1000).result.subject, "fr");
  assert.equal(advance({ ...running, paperSubject: undefined }, 1000).result.subject, undefined);
});

test("the stored subject is the switcher choice, null for all or none", () => {
  assert.equal(resolveFocusSubject({ selected: "afm" }), "afm");
  assert.equal(resolveFocusSubject({ selected: " FR " }), "fr");
  assert.equal(resolveFocusSubject({ selected: "all" }), null);
  assert.equal(resolveFocusSubject({ selected: "" }), null);
  assert.equal(resolveFocusSubject({}), null);
  assert.equal(resolveFocusSubject({ selected: "custom:film" }), "custom:film");
});

test("a task naming a paper beats the switcher; other titles do not override it", () => {
  assert.equal(resolveFocusSubject({ selected: "all", intention: "DT - residential status", hasTask: true }), "dt");
  assert.equal(resolveFocusSubject({ selected: "afm", intention: "Audit: sampling", hasTask: true }), "audit");
  assert.equal(resolveFocusSubject({ selected: "afm", intention: "Revise chapter 3", hasTask: true }), "afm");
  // Free-text titles are matched later, when time is read, so the choice stays as made.
  assert.equal(resolveFocusSubject({ selected: "afm", intention: "Audit: sampling", hasTask: false }), "afm");
  assert.equal(resolveFocusSubject({ selected: "all", intention: "FR practice", hasTask: false }), null);
  // A title naming two papers is ambiguous.
  assert.equal(resolveFocusSubject({ selected: "ibs", intention: "FR and Audit", hasTask: true }), "ibs");
});

test("sessions without a stored subject fall back to a paper named in the title", () => {
  assert.equal(sessionSubject({ subject: "afm", intention: "FR" }, options), "afm");
  assert.equal(sessionSubject({ subject: null, intention: "FR - leases" }, options), "fr");
  assert.equal(sessionSubject({ subject: null, intention: "Reading" }, options), null);
  assert.equal(sessionSubject({ subject: "all", intention: null }, options), null);
  assert.equal(sessionSubject({ subject: null, intention: "Film" }, options), "custom:film");
});

test("IST week starts Monday 00:00 India time", () => {
  // Wed 16 Dec 2026 10:00 IST
  assert.equal(istWeekStart(new Date("2026-12-16T04:30:00Z")).toISOString(), "2026-12-13T18:30:00.000Z");
  // Mon 14 Dec 00:10 IST is Sunday 18:40 UTC: still the week starting 14 Dec.
  assert.equal(istWeekStart(new Date("2026-12-13T18:40:00Z")).toISOString(), "2026-12-13T18:30:00.000Z");
  // Sun 20 Dec 23:50 IST
  assert.equal(istWeekStart(new Date("2026-12-20T18:20:00Z")).toISOString(), "2026-12-13T18:30:00.000Z");
});

test("study time adds up per paper, in total and this week", () => {
  const weekStart = new Date("2026-12-13T18:30:00Z");
  const { byPaper, totalMinutes, weekMinutes } = aggregateStudyTime(
    [
      { subject: "afm", intention: null, focusMinutes: 25, completedAt: "2026-12-16T05:00:00Z" },
      { subject: "afm", intention: null, focusMinutes: 50, completedAt: "2026-12-10T05:00:00Z" },
      { subject: null, intention: "Financial Reporting leases", focusMinutes: 30, completedAt: "2026-12-15T05:00:00Z" },
      { subject: null, intention: "Daydreaming", focusMinutes: 99, completedAt: "2026-12-15T05:00:00Z" },
      // Exactly at the boundary counts as this week.
      { subject: "fr", intention: null, focusMinutes: 5, completedAt: "2026-12-13T18:30:00Z" },
    ],
    options,
    weekStart,
  );
  assert.deepEqual(byPaper.get("afm"), { totalMinutes: 75, weekMinutes: 25 });
  assert.deepEqual(byPaper.get("fr"), { totalMinutes: 35, weekMinutes: 35 });
  assert.equal(byPaper.has("audit"), false);
  assert.equal(totalMinutes, 110);
  assert.equal(weekMinutes, 60);
});

test("durations read as hours and minutes", () => {
  assert.equal(formatStudied(0), "0m");
  assert.equal(formatStudied(45), "45m");
  assert.equal(formatStudied(120), "2h");
  assert.equal(formatStudied(125), "2h 5m");
  assert.equal(formatStudied(-3), "0m");
});
