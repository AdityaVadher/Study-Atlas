type TrackedChapter = {
  difficulty: string;
  lectureDone: boolean;
  revision1Done: boolean;
  revision2Done: boolean;
  revision3Done: boolean;
};

export type SubjectSummary = {
  chapters: number;
  lectures: number;
  revisions: [number, number, number];
  difficult: number;
  /** Share of lecture and revision checkpoints done, 0-100. */
  percent: number;
};

/** One subject's row of the tracker: lectures x/n, R1/R2/R3 counts and chapters flagged difficult. */
export function summarizeSubject(chapters: TrackedChapter[]): SubjectSummary {
  const count = (test: (chapter: TrackedChapter) => boolean) => chapters.filter(test).length;
  const lectures = count((chapter) => chapter.lectureDone);
  const revisions: [number, number, number] = [
    count((chapter) => chapter.revision1Done),
    count((chapter) => chapter.revision2Done),
    count((chapter) => chapter.revision3Done),
  ];
  const total = chapters.length * 4;
  return {
    chapters: chapters.length,
    lectures,
    revisions,
    difficult: count((chapter) => chapter.difficulty === "difficult"),
    percent: total ? Math.round(((lectures + revisions[0] + revisions[1] + revisions[2]) / total) * 100) : 0,
  };
}
