"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import type { CourseTree } from "@/lib/course-notes";
import { studySubjectOptions, type StudySubject } from "@/lib/study-subjects";
import type { NoteFile } from "./notes-library";

const storageKey = (owner: string) => "study-atlas:notes-course-tree:" + owner;

const listeners = new Set<() => void>();
const memory = new Map<string, string>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
function read(key: string) {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? "";
  } catch {
    return memory.get(key) ?? "";
  }
}
function parse(raw: string) {
  try {
    const saved = JSON.parse(raw || "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Collapsible published course PDFs: paper > kind > files. State is remembered per account on this device. */
export function NotesCourseTree({ tree, subjects, owner, filtering, renderFile }: {
  tree: CourseTree<NoteFile>;
  subjects: StudySubject[];
  owner: string;
  filtering: boolean;
  renderFile: (file: NoteFile) => ReactNode;
}) {
  const key = storageKey(owner);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "");
  const open = parse(raw);
  const save = (next: string[]) => {
    const value = JSON.stringify(next);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Blocked storage: the tree still works for this visit.
    }
    memory.set(key, value);
    listeners.forEach(listener => listener());
  };
  const expanded = (id: string) => filtering || open.includes(id);
  const toggle = (id: string) => {
    if (!filtering) save(open.includes(id) ? open.filter(item => item !== id) : [...open, id]);
  };
  return (
    <div className="course-tree">
      {tree.map(group => {
        const paper = subjects.find(item => item.key === group.subject) ?? studySubjectOptions([group.subject])[0];
        const subjectId = group.subject;
        const subjectOpen = expanded(subjectId);
        return (
          <div key={subjectId} className="course-subject" data-course-paper={paper.icon}>
            <h3>
              <button type="button" aria-expanded={subjectOpen} aria-controls={"course-" + subjectId}
                aria-disabled={filtering || undefined} onClick={() => toggle(subjectId)}>
                <ChevronRight className="course-chevron" size={16} aria-hidden />
                <Image alt="" src={`/recall/${paper.icon}.svg`} width={22} height={22} unoptimized />
                <span className="course-name"><strong>{paper.code}</strong><small>{paper.name}</small></span>
                <span className="course-count" aria-label={group.total + (group.total === 1 ? " document" : " documents")}>{group.total}</span>
              </button>
            </h3>
            <div id={"course-" + subjectId} hidden={!subjectOpen}>
              {group.branches.map(branch => {
                const id = subjectId + ":" + branch.id;
                const branchOpen = expanded(id);
                return (
                  <div key={id} className="course-branch">
                    <h4>
                      <button type="button" aria-expanded={branchOpen} aria-controls={"course-" + id}
                        aria-disabled={filtering || undefined} onClick={() => toggle(id)}>
                        <ChevronRight className="course-chevron" size={15} aria-hidden />
                        <span>{branch.label}</span>
                        <span className="course-count" aria-label={branch.files.length + (branch.files.length === 1 ? " document" : " documents")}>{branch.files.length}</span>
                      </button>
                    </h4>
                    <ul id={"course-" + id} className="document-grid" hidden={!branchOpen}>
                      {branch.files.map(renderFile)}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
