import Image from "next/image";

// Only the user's actual subjects become shortcuts. Recognise the Final kit's
// long labels as well as codes from imported decks; keep custom names intact.
const papers = [
  { code: "AFM", match: /^(afm|advanced financial management)$/i, icon: "chart-line-up", wash: "#ffe6b7" },
  { code: "FR", match: /^(fr|financial reporting)$/i, icon: "book-open", wash: "#ccddff" },
  { code: "Audit", match: /^(audit|advanced auditing(, assurance and professional ethics)?)$/i, icon: "magnifying-glass", wash: "#eedbfd" },
  { code: "DT", match: /^(dt|direct tax( laws( and international taxation)?)?)$/i, icon: "scales", wash: "#d9efcc" },
  { code: "IDT", match: /^(idt|indirect tax( laws)?)$/i, icon: "receipt", wash: "#ffe4df" },
  { code: "IBS", match: /^(ibs|integrated business solutions)$/i, icon: "briefcase", wash: "#fff6cb" },
];

export function reviewPaper(subject: string) {
  const known = papers.find(paper => paper.match.test(subject));
  if (known) return known;
  const index = Array.from(subject).reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % papers.length, 0);
  return { ...papers[index], code: subject };
}

export function ReviewSubjects({ subjects, selected, onSelect }: {
  subjects: string[];
  selected: string;
  onSelect: (subject: string) => void;
}) {
  if (subjects.length < 2) return null;
  const labels = subjects.map(name => {
    const rank = papers.findIndex(p => p.match.test(name));
    return { name, ...reviewPaper(name), order: rank < 0 ? papers.length : rank };
  }).sort((a, b) => a.order - b.order);
  return (
    <div className="recall-subjects" role="group" aria-label="Switch subject">
      {labels.map(({ name, icon, code }, i) => (
        <button key={name} type="button" aria-pressed={selected === name}
          title={name} aria-label={code === name ? name : code + " · " + name}
          onClick={() => onSelect(name)}
          onKeyDown={event => {
            const n = labels.length;
            const next = ({ ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n,
              Home: 0, End: n - 1 } as Record<string, number>)[event.key];
            if (next === undefined) return;
            event.preventDefault();
            onSelect(labels[next].name);
            event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
          }}>
          <Image alt="" src={`/recall/${icon}.svg`} width={23} height={23} unoptimized />
          <span>{code}</span>
        </button>
      ))}
    </div>
  );
}
