"use client";

import { Brain, Files, FolderOpen, GraduationCap, ListChecks, NotebookTabs, TimerReset } from "lucide-react";

import { SectionTabs } from "@/components/section-tabs";

export function StudyTabs() {
  return (
    <SectionTabs
      tabs={[
        { href: "/study", label: "Overview", icon: GraduationCap },
        { href: "/study/files", label: "Library", icon: FolderOpen },
        { href: "/study/course-track", label: "Course Track", icon: ListChecks },
        { href: "/study/notes", label: "Notes", icon: NotebookTabs },
        { href: "/study/flashcards", label: "Flashcards", icon: Brain },
        { href: "/study/focus", label: "Focus", icon: TimerReset },
        { href: "/study/past-papers", label: "Past Year Mapping", icon: Files },
      ]}
    />
  );
}
