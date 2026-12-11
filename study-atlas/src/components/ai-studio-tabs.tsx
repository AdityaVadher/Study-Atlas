"use client";

import { Brain, MessageSquareText, NotebookPen, Sparkles } from "lucide-react";

import { SectionTabs } from "@/components/section-tabs";

export function AiStudioTabs() {
  return (
    <SectionTabs
      tabs={[
        { href: "/ai-studio", label: "Studio", icon: Sparkles },
        { href: "/ai-studio/notes", label: "AI Notes", icon: NotebookPen },
        { href: "/ai-studio/flashcards", label: "AI Flashcards", icon: Brain },
        { href: "/ai-studio/ask", label: "Ask Library", icon: MessageSquareText },
      ]}
    />
  );
}
