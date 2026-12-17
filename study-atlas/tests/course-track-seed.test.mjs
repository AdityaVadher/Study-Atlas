import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCatalogSeed,
  seedChapterRows,
  seedChapterTitle,
  seedSubjectRows,
  sortCatalogChapters,
  sortTrackSubjects,
} from "../src/lib/course-track-seed.ts";
import { summarizeSubject } from "../src/lib/course-track-summary.ts";

const subjects = [
  { id: "fr", code: "FR", name: "Financial Reporting", sort_order: 1 },
  { id: "afm", code: "AFM", name: "Advanced Financial Management", sort_order: 2 },
  { id: "audit", code: "AUDIT", name: "Auditing (catalog name)", sort_order: 3 },
  { id: "x", code: "ZZ", name: "  Extra Paper ", sort_order: 9 },
];
const chapters = [
  { subject_id: "afm", number: "10", title: "Ten", sort_order: 1000 },
  { subject_id: "afm", number: "2", title: "Two", sort_order: 200 },
  { subject_id: "afm", number: "1", title: "One", sort_order: 100 },
  { subject_id: "fr", number: "3A", title: "Three A", sort_order: 350 },
  { subject_id: "fr", number: "3", title: "Three", sort_order: 300 },
  { subject_id: "audit", number: "1", title: "Chapter 1 Nature", sort_order: 100 },
];

test("catalog seed lists papers AFM, FR, Audit first with display names, then others", () => {
  const seed = buildCatalogSeed(subjects, chapters);
  assert.deepEqual(seed.map((s) => s.name), [
    "Advanced Financial Management",
    "Financial Reporting",
    "Advanced Auditing, Assurance and Professional Ethics",
    "Extra Paper",
  ]);
});

test("chapters are in numeric order, not text order, and keep their number in the title", () => {
  const seed = buildCatalogSeed(subjects, chapters);
  assert.deepEqual(seed[0].chapters, ["Ch 1 · One", "Ch 2 · Two", "Ch 10 · Ten"]);
  assert.deepEqual(seed[1].chapters, ["Ch 3 · Three", "Ch 3A · Three A"]);
  assert.deepEqual(sortCatalogChapters([{ number: "9", sort_order: 1 }, { number: "11", sort_order: 2 }]).map((c) => c.number), ["9", "11"]);
});

test("titles already carrying a chapter number are not prefixed twice", () => {
  assert.equal(seedChapterTitle("1", "Chapter 1 Nature"), "Chapter 1 Nature");
  assert.equal(seedChapterTitle(" 4 ", " Leases "), "Ch 4 · Leases");
});

test("rows: one per subject with ordered timestamps; chapters only for inserted subjects", () => {
  const seed = buildCatalogSeed(subjects, chapters);
  const rows = seedSubjectRows("u1", seed, 1_000);
  assert.equal(rows.length, 4);
  assert.ok(rows.every((r) => r.user_id === "u1"));
  assert.deepEqual(rows.map((r) => Date.parse(r.created_at)), [1000, 1001, 1002, 1003]);

  // A concurrent call lost the race for AFM: nothing is written for it.
  const inserted = new Map([[seed[1].name, "id-fr"]]);
  const chapterRows = seedChapterRows(inserted, seed, 5_000);
  assert.equal(chapterRows.length, 2);
  assert.ok(chapterRows.every((r) => r.subject_id === "id-fr" && r.difficulty === "medium" && !r.lecture_done));
  assert.deepEqual(chapterRows.map((r) => Date.parse(r.created_at)), [5000, 5001]);
  assert.equal(seedChapterRows(new Map(), seed, 0).length, 0);
});

test("subjects sort by paper order then name", () => {
  const sorted = sortTrackSubjects([{ name: "Zebra" }, { name: "IBS" }, { name: "Direct Tax Laws and International Taxation" }, { name: "AFM" }, { name: "Alpha" }]);
  assert.deepEqual(sorted.map((s) => s.name), ["AFM", "Direct Tax Laws and International Taxation", "IBS", "Alpha", "Zebra"]);
});

test("subject summary counts lectures, revisions and difficult chapters", () => {
  const base = { difficulty: "medium", lectureDone: false, revision1Done: false, revision2Done: false, revision3Done: false };
  assert.deepEqual(summarizeSubject([]), { chapters: 0, lectures: 0, revisions: [0, 0, 0], difficult: 0, percent: 0 });
  const summary = summarizeSubject([
    { ...base, lectureDone: true, revision1Done: true, difficulty: "difficult" },
    { ...base, lectureDone: true, revision1Done: true, revision2Done: true, revision3Done: true },
    base,
  ]);
  assert.deepEqual(summary, { chapters: 3, lectures: 2, revisions: [2, 1, 1], difficult: 1, percent: 50 });
});
