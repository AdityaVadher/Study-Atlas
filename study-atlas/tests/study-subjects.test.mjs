import assert from "node:assert/strict";
import { test } from "node:test";
import { explicitStudySubject, noteSubjectHref, studySubjectKey, studySubjectOptions } from "../src/lib/study-subjects.ts";

test("canonical subject identities match full names and codes without duplicating shortcuts", () => {
  assert.equal(studySubjectKey(" fr "), "fr");
  assert.equal(studySubjectKey("Advanced Auditing, Assurance and Professional Ethics"), "audit");
  const defaults = studySubjectOptions([], ["Financial Reporting", "FR", "Audit"]);
  assert.deepEqual(defaults.map(option => option.code), ["FR", "Audit"]);
  assert.deepEqual(studySubjectOptions(), []);
  const custom = studySubjectOptions(["Film", "Data science", "FR"], ["film", "Financial Reporting"]);
  assert.deepEqual(custom.map(option => option.code), ["FR", "Film", "Data science"]);
});

test("subject filtering uses explicit names, not fragments or guesses", () => {
  const options = studySubjectOptions(["AFM", "FR", "Audit", "DT", "IDT", "IBS"]);
  assert.equal(explicitStudySubject("Audit sampling", options), "audit");
  assert.equal(explicitStudySubject("FR: finish lease accounting", options), "fr");
  assert.equal(explicitStudySubject("Indirect tax: a question", options), "idt");
  assert.equal(explicitStudySubject("A draft for the afternoon", options), undefined);
  assert.equal(explicitStudySubject("FR and Audit revision", options), undefined);
  assert.equal(explicitStudySubject("Lease accounting", options), undefined);
  assert.equal(explicitStudySubject("Plane C++: revision", studySubjectOptions(["C++"])), "custom:c++");
});

test("the Notes filter does not replace a saved page or folder URL", () => {
  assert.equal(noteSubjectHref("/study/notes/example?page=2#zoom", "fr"), "/study/notes/example?page=2&subject=fr#zoom");
  assert.equal(noteSubjectHref("/study/notes?folder=abc&subject=fr", "all"), "/study/notes?folder=abc");
});

test("plan subjects fall back to every CA Final paper", async () => {
  const { planSubjects } = await import("../src/lib/study-subjects.ts");
  assert.equal(planSubjects(undefined).length, 6);
  assert.deepEqual(planSubjects(["Financial Reporting"]), ["Financial Reporting"]);
});
