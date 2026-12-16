import Image from "next/image";
import { allStudySubjects, type StudySubject } from "@/lib/study-subjects";

export function ReviewSubjects({ subjects, selected, onSelect, disabled = false }: {
  subjects: StudySubject[];
  selected: string;
  onSelect: (subject: string) => void;
  disabled?: boolean;
}) {
  if (!subjects.length) return null;
  return (
    <div className="recall-subjects" role="group" aria-label="Switch subject">
      {subjects.map(({ key, name, icon, code }, i) => (
        <button key={key} type="button" aria-pressed={selected === key}
          title={selected === key && !disabled ? name + " · Show all subjects" : name}
          aria-description={selected === key && !disabled ? "Select again to show all subjects" : undefined}
          aria-label={code === name ? name : code + " · " + name}
          disabled={disabled}
          onClick={() => onSelect(selected === key ? allStudySubjects : key)}
          onKeyDown={event => {
            const n = subjects.length;
            const next = ({ ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n,
              Home: 0, End: n - 1 } as Record<string, number>)[event.key];
            if (next === undefined) return;
            event.preventDefault();
            onSelect(subjects[next].key);
            event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
          }}>
          <Image alt="" src={`/recall/${icon}.svg`} width={23} height={23} unoptimized />
          <span>{code}</span>
        </button>
      ))}
    </div>
  );
}
