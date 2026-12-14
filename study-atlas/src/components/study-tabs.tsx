"use client";
import {
  Brain,
  Files,
  FolderOpen,
  ListChecks,
  NotebookTabs,
  TimerReset,
} from "lucide-react";
import { SectionTabs } from "@/components/section-tabs";

export function StudyTabs() {
  return (
    <SectionTabs
      tabs={[
        { href: "/study/flashcards", label: "Flashcards", icon: Brain },
        { href: "/study/notes", label: "Notes", icon: NotebookTabs },
        { href: "/study/focus", label: "Focus", icon: TimerReset },
        { href: "/study/files", label: "Library", icon: FolderOpen },
      ]}
    />
  );
}

export function CourseTabs() {
  return (
    <SectionTabs
      tabs={[
        { href: "/course-track", label: "Course Track", icon: ListChecks },
        {
          href: "/course-track/mapping",
          label: "Past Year Mapping",
          icon: Files,
        },
      ]}
    />
  );
}
