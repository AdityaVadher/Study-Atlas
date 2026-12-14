import {Bookshelf} from "@/components/bookshelf";
import {isAdminUser} from "@/lib/admin";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { LectureNoteForm } from "@/components/lecture-note-form";
import { NotesWorkspace } from "@/components/notes-workspace";
import { StudyTabs } from "@/components/study-tabs";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";
import { ChevronDown, UploadCloud } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notes",
  description: "Read, edit, upload, and generate private Study Atlas notes and lecture files.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function NotesPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedNotesPageDataForUser } = await import("@/lib/materials");
  const data = await timed("page.notes.totalData", () => getCachedNotesPageDataForUser(user.id));
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";

  return (
    <AppShell
      title="Notebook, not note cards."
      description="Generated notes now read like a clean study document, with files on the left and the selected note on the right."
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
    >
      <StudyTabs />
      <Bookshelf userId={user.id} admin={isAdminUser(user)} notes />
      <NotesWorkspace guides={data.guides} lectureNotes={data.lectureNotes} />

      <details className="group rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] shadow-[0_16px_45px_var(--shadow-color)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color:var(--accent-soft)] text-[color:var(--accent)]">
              <UploadCloud className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold">Drop lecture notes</h3>
              <p className="mt-1 truncate text-sm text-[color:var(--muted)]">
                Collapsed by default. Open only when you want to add lecture files or Drive links.
              </p>
            </div>
          </div>
          <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-xs font-semibold text-[color:var(--foreground-soft)]">
            <span className="hidden group-open:inline">Close uploader</span>
            <span className="group-open:hidden">Open uploader</span>
            <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
          </div>
        </summary>
        <div className="border-t border-[color:var(--border-soft)] px-5 pb-5 pt-4">
          <LectureNoteForm folders={data.folders} materials={data.materials} />
        </div>
      </details>
    </AppShell>
  );
}
