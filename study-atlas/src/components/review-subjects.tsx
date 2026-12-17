import { useFolioIndicator } from "./use-folio-indicator";
import Image from "next/image";
import { allStudySubjects, type StudySubject } from "@/lib/study-subjects";

export function ReviewSubjects({ subjects, selected, onSelect, disabled = false }: {
  subjects: StudySubject[];
  selected: string;
  onSelect: (subject: string) => void;
  disabled?: boolean;
}) {
  const indicator = useFolioIndicator(selected);
  if (!subjects.length) return null;
  const options = subjects;
  return (
    <div ref={indicator} className="recall-subjects" role="group" aria-label="Switch subject">
      {options.map(({ key, name, icon, code }, i) => {
        const on = selected === key;
        return (
        <button key={key} type="button" aria-pressed={on}
          title={on && !disabled ? name + " · Show all subjects" : name}
          aria-description={on && !disabled ? "Select again to show all subjects" : undefined}
          aria-label={code === name ? name : code + " · " + name}
          disabled={disabled}
          onClick={() => onSelect(on ? allStudySubjects : key)}
          onKeyDown={event => {
            const n = options.length;
            const next = ({ ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n,
              Home: 0, End: n - 1 } as Record<string, number>)[event.key];
            if (next === undefined) return;
            event.preventDefault();
            onSelect(options[next].key);
            event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
          }}>
          <Image alt="" src={`/recall/${icon}.svg`} width={23} height={23} unoptimized />
          <span>{code}</span>
        </button>
        );
      })}
    </div>
  );
}
