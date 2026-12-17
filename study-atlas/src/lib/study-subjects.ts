/** Presentation and matching only. Unknown notes/tasks stay in All subjects. */
const papers = [
  { key: "afm", code: "AFM", name: "Advanced Financial Management", icon: "chart-line-up", aliases: ["afm", "advanced financial management"] },
  { key: "fr", code: "FR", name: "Financial Reporting", icon: "book-open", aliases: ["fr", "financial reporting"] },
  { key: "audit", code: "Audit", name: "Advanced Auditing, Assurance and Professional Ethics", icon: "magnifying-glass", aliases: ["audit", "auditing", "advanced auditing", "advanced auditing, assurance and professional ethics"] },
  { key: "dt", code: "DT", name: "Direct Tax Laws and International Taxation", icon: "scales", aliases: ["dt", "direct tax", "direct tax laws", "direct tax laws and international taxation"] },
  { key: "idt", code: "IDT", name: "Indirect Tax Laws", icon: "receipt", aliases: ["idt", "indirect tax", "indirect tax laws"] },
  { key: "ibs", code: "IBS", name: "Integrated Business Solutions", icon: "briefcase", aliases: ["ibs", "integrated business solutions"] },
] as const;

export const allStudySubjects = "all";
/** The six paper keys in display order. */
export const allPaperKeys: string[] = papers.map(paper => paper.key);
export type StudySubject = { key: string; code: string; name: string; icon: string };
const clean = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function studySubjectKey(label: string) {
  const normalized = clean(label);
  return papers.find(paper => paper.aliases.some(alias => alias === normalized))?.key ?? "custom:" + normalized;
}

/** Subjects for the switcher: the study plan's, or every CA Final paper before a plan exists. */
export function planSubjects(configured?: string[] | null): string[] {
  return configured?.some(name => name.trim()) ? configured : papers.map(paper => paper.name);
}

export function studySubjectOptions(configured: string[] = [], observed: string[] = []): StudySubject[] {
  const used = new Map<string, StudySubject>();
  for (const name of [...configured, ...observed]) {
    if (!name.trim()) continue;
    const key = studySubjectKey(name);
    if (used.has(key)) continue;
    const paper = papers.find(item => item.key === key);
    if (paper) {
      used.set(key, paper);
    } else {
      const index = Array.from(key).reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % papers.length, 0);
      used.set(key, { ...papers[index], key, name: name.trim(), code: name.trim() });
    }
  }
  const rank = (key: string) => { const index = papers.findIndex(p => p.key === key); return index === -1 ? papers.length : index; };
  return [...used.values()].sort((a, b) => rank(a.key) - rank(b.key));
}

export function explicitStudySubject(value: string, options: StudySubject[]): string | undefined {
  const normalized = clean(value);
  if (!normalized) return undefined;
  const exact = studySubjectKey(normalized);
  if (options.some(option => option.key === exact)) return exact;
  const matches = options.filter(option => {
    const names = papers.find(paper => paper.key === option.key)?.aliases ?? [clean(option.name)];
    return names.some(name => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp("(?:^|[^\\p{L}\\p{N}])" + escaped + "(?=$|[^\\p{L}\\p{N}])", "u").test(normalized);
    });
  });
  // A mixed title is not enough to classify a note or task.
  return matches.length === 1 ? matches[0].key : undefined;
}

/** Preserve saved page, folder and tab parameters when opening notes in a subject. */
export function noteSubjectHref(href: string, subject: string) {
  const [relative, hash] = href.split("#", 2);
  const [path, query] = relative.split("?", 2);
  const params = new URLSearchParams(query);
  if (subject !== allStudySubjects) params.set("subject", subject);
  else params.delete("subject");
  const search = params.toString();
  return path + (search ? "?" + search : "") + (hash ? "#" + hash : "");
}
