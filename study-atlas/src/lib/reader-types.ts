export type Question = {
  label: string;
  page: number;
  top: number;
  cards: string[];
};
export type DocumentInfo = {
  id: string;
  title: string;
  kind: string;
  questions: Question[];
  pages: number;
  published: boolean;
};
export type Stroke = {
  tool: "Pen" | "Highlight";
  colour?: string;
  width?: number;
  points: [number, number][];
};
export function solvedQuestion(q: Question, solved: Set<string>) {
  return q.cards.length > 0 && q.cards.every((id) => solved.has(id));
}
