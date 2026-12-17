import assert from "node:assert/strict";
import { test } from "node:test";
import { courseTitle, groupCourseFiles, isCourseFile } from "../src/lib/course-notes.ts";

const doc = (title, kind = "Module", published = true) => ({ title, kind, published, type: "reader" });

test("course titles map codes to papers and ignore unknown codes", () => {
  assert.deepEqual(courseTitle("AUDIT · RTP Nov 2026"), { subject: "audit", rest: "RTP Nov 2026" });
  assert.equal(courseTitle("XYZ · Something"), null);
  assert.equal(courseTitle("Lecture notes"), null);
  assert.equal(isCourseFile(doc("FR · Ch 1 Intro")), true);
  assert.equal(isCourseFile(doc("FR · Ch 1 Intro", "Module", false)), false);
  assert.equal(isCourseFile(doc("FR · Mine", "Handwritten")), false);
});

test("groups follow paper order, branch order, chapter number and newest sitting", () => {
  const tree = groupCourseFiles([
    doc("IDT · Ch 31 Customs: Refund"), doc("FR · Ch 10 Segments"), doc("FR · Ch 2 Leases"),
    doc("FR · Exam May 2025", "Past paper"), doc("FR · Exam Nov 2025", "Past paper"), doc("FR · Misc paper", "Past paper"),
    doc("FR · RTP Nov 2026", "RTP"), doc("Private note", "Module"),
  ], ["afm", "fr", "audit", "dt", "idt", "ibs"]);
  assert.deepEqual(tree.map(item => [item.subject, item.total]), [["fr", 6], ["idt", 1]]);
  const [fr] = tree;
  assert.deepEqual(fr.branches.map(branch => branch.label), ["Study material", "Past papers", "RTPs"]);
  assert.deepEqual(fr.branches[0].files.map(file => file.title), ["FR · Ch 2 Leases", "FR · Ch 10 Segments"]);
  assert.deepEqual(fr.branches[1].files.map(file => file.title), ["FR · Exam Nov 2025", "FR · Exam May 2025", "FR · Misc paper"]);
});

test("partition keeps unmatched papers outside the tree", async () => {
  const { partitionCourseFiles } = await import("../src/lib/course-notes.ts");
  const mine = doc("My own mock", "Past paper", false);
  const odd = doc("XYZ · Paper", "Past paper");
  const { tree, rest } = partitionCourseFiles([mine, doc("DT · RTP May 2026", "RTP"), odd, doc("DT · RTP Nov 2025", "RTP")], ["dt"]);
  assert.deepEqual(tree[0].branches[0].files.map(file => file.title), ["DT · RTP May 2026", "DT · RTP Nov 2025"]);
  assert.deepEqual(rest, [mine, odd]);
});

test("notes linked to course PDFs file under the same paper, after study material", () => {
  const linked = (course) => ({ title: "My notes", kind: "Handwritten", published: false, type: "reader", course });
  assert.equal(isCourseFile(linked("AUDIT · Ch 2 Quality Control")), true);
  assert.equal(isCourseFile(linked("Private PDF")), false);
  assert.equal(isCourseFile({ title: "Mine", kind: "Handwritten", published: false, type: "reader" }), false);
  const tree = groupCourseFiles([doc("AUDIT · Ch 2 Quality Control"), linked("AUDIT · Ch 2 Quality Control")], ["audit"]);
  assert.deepEqual(tree[0].branches.map(branch => branch.label), ["Study material", "My side notes"]);
});
