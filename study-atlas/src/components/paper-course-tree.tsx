"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { studySubjectOptions } from "@/lib/study-subjects";
import { useStoredOpenIds } from "./use-stored-open-ids";

export type PaperGroup = {
  subject: string;
  total: number;
  done: number;
  branches: { id: string; label: string; done: number; rows: { id: string; node: ReactNode }[] }[];
};

const plural = (n: number, word: string) => n + " " + word + (n === 1 ? "" : "s");

/** Exam papers by paper and kind. Collapsed by default; open sections are remembered per account on this device. */
export function PaperCourseTree({ groups, owner, filtering }: { groups: PaperGroup[]; owner: string; filtering: boolean }) {
  const [open, save] = useStoredOpenIds("study-atlas:paper-course-tree:" + owner);
  const expanded = (id: string) => filtering || open.includes(id);
  const toggle = (id: string) => {
    if (!filtering) save(open.includes(id) ? open.filter(item => item !== id) : [...open, id]);
  };
  const subjects = studySubjectOptions(groups.map(group => group.subject));
  return (
    <div className="paper-tree">
      {groups.map(group => {
        const paper = subjects.find(item => item.key === group.subject) ?? subjects[0];
        const isOpen = expanded(group.subject);
        return (
          <div key={group.subject} className="paper-subject" data-course-paper={paper.icon}>
            <h3>
              <button type="button" aria-expanded={isOpen} aria-controls={"papers-" + group.subject}
                aria-disabled={filtering || undefined} onClick={() => toggle(group.subject)}>
                <ChevronRight className="paper-chevron" size={16} aria-hidden />
                <Image alt="" src={`/recall/${paper.icon}.svg`} width={22} height={22} unoptimized />
                <span className="paper-name"><strong>{paper.code}</strong><small>{paper.name}</small></span>
                <span className="paper-count">{plural(group.total, "paper")} · {group.done} done</span>
              </button>
            </h3>
            <div id={"papers-" + group.subject} hidden={!isOpen}>
              {group.branches.map(branch => (
                <section key={branch.id} className="paper-branch" aria-label={group.subject + " " + branch.label}>
                  <h4>{branch.label} <small>{branch.rows.length} · {branch.done} done</small></h4>
                  <ul>{branch.rows.map(row => <li key={row.id}>{row.node}</li>)}</ul>
                </section>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
