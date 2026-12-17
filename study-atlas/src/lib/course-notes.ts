import { studySubjectKey } from "./study-subjects.ts";

/** Published course PDFs are titled "<paper code> · <title>". Pure helpers, no server imports. */
export const courseBranches = [
  { id: "module", kind: "Module", label: "Study material" },
  { id: "notes", kind: "Side note", label: "My side notes" },
  { id: "past", kind: "Past paper", label: "Past papers" },
  { id: "rtp", kind: "RTP", label: "RTPs" },
  { id: "mtp", kind: "MTP", label: "MTPs" },
] as const;
export type CourseBranchId = (typeof courseBranches)[number]["id"];
/** `course`: the title of the course PDF a linked note belongs to. */
export type CourseCandidate = { title: string; kind?: string; published?: boolean; type?: string; course?: string };

const separator = /^\s*([A-Za-z]{2,6})\s*·\s*(\S.*)$/;
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The paper key and the rest of the title, or null when the code is not one of the six papers. */
export function courseTitle(title: string): { subject: string; rest: string } | null {
  const match = separator.exec(title);
  if (!match) return null;
  const subject = studySubjectKey(match[1]);
  return subject.startsWith("custom:") ? null : { subject, rest: match[2].trim() };
}

export function courseBranch(kind?: string) {
  return courseBranches.find(branch => branch.kind === kind);
}

/** Published reader PDFs of a course kind with a paper code. Own notes and folders never qualify. */
export function isCourseFile(file: CourseCandidate) {
  if ((file.type ?? "reader") !== "reader") return false;
  // A note linked to a course PDF files under the same paper, in "My side notes".
  if (file.course) return courseTitle(file.course) !== null;
  return file.published === true && file.kind !== "Side note" && Boolean(courseBranch(file.kind)) && courseTitle(file.title) !== null;
}
/** The branch kind a course file sorts into. */
export const courseKind = (file: CourseCandidate) => (file.course ? "Side note" : file.kind);

export function chapterNumber(rest: string) {
  const match = /^(?:ch(?:apter)?\.?\s*)(\d+)/i.exec(rest);
  return match ? Number(match[1]) : null;
}

/** Month index (year * 12 + month) for titles such as "Exam May 2025" or "RTP Nov 2026". */
export function sittingValue(rest: string) {
  const match = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{4})\b/i.exec(rest);
  return match ? Number(match[2]) * 12 + months.indexOf(match[1].toLowerCase()) : null;
}

const byTitle = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

export function compareCourseFiles(branch: CourseBranchId, a: { title: string }, b: { title: string }) {
  const first = courseTitle(a.title)?.rest ?? a.title;
  const second = courseTitle(b.title)?.rest ?? b.title;
  if (branch === "module" || branch === "notes") {
    const x = chapterNumber(first);
    const y = chapterNumber(second);
    if (x !== null && y !== null && x !== y) return x - y;
    if (x !== null && y === null) return -1;
    if (x === null && y !== null) return 1;
  } else {
    const x = sittingValue(first);
    const y = sittingValue(second);
    if (x !== null && y !== null && x !== y) return y - x;
    if (x !== null && y === null) return -1;
    if (x === null && y !== null) return 1;
  }
  return byTitle(first, second);
}

export type CourseTree<T> = {
  subject: string;
  total: number;
  branches: { id: CourseBranchId; label: string; files: T[] }[];
}[];

/** Group course files by paper (in the given paper order) and kind. Papers with no files are omitted. */
export function groupCourseFiles<T extends CourseCandidate>(files: T[], paperOrder: string[]): CourseTree<T> {
  const bySubject = new Map<string, T[]>();
  for (const file of files) {
    const parsed = isCourseFile(file) ? courseTitle(file.course ?? file.title) : null;
    if (parsed) bySubject.set(parsed.subject, [...(bySubject.get(parsed.subject) ?? []), file]);
  }
  const rank = (key: string) => { const i = paperOrder.indexOf(key); return i < 0 ? paperOrder.length : i; };
  return [...bySubject.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([subject, items]) => ({
      subject,
      total: items.length,
      branches: courseBranches
        .map(branch => ({
          id: branch.id,
          label: branch.label,
          files: items.filter(file => courseKind(file) === branch.kind).sort((a, b) => compareCourseFiles(branch.id, a, b)),
        }))
        .filter(branch => branch.files.length),
    }));
}

/** The course tree plus the files that did not fit it (private uploads, unknown paper codes), in their original order. */
export function partitionCourseFiles<T extends CourseCandidate>(files: T[], paperOrder: string[]) {
  const tree = groupCourseFiles(files, paperOrder);
  const grouped = new Set<T>(tree.flatMap(group => group.branches.flatMap(branch => branch.files)));
  return { tree, rest: files.filter(file => !grouped.has(file)) };
}
