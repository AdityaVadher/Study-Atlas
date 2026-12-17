import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { NotesLibrary, type NoteFile } from "@/components/notes-library";
import { isAdminUser } from "@/lib/admin";
import { getCurrentAccountUser } from "@/lib/auth";
import { getCachedNotesPageDataForUser } from "@/lib/materials";
import { isNoteDocument } from "@/lib/reader-types";
import { documents } from "@/lib/reader";
import { isCourseFile } from "@/lib/course-notes";
import { getSupabaseAppSettings } from "@/lib/supabase-productivity";
import { planSubjects, studySubjectOptions } from "@/lib/study-subjects";

export const metadata: Metadata = {
  title: "Notes",
  description: "Read and annotate your private Study Atlas notes.",
  robots: { index: false, follow: false },
};

export default async function NotesLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const [docs, { guides, lectureNotes, materials, folders }, settings] = await Promise.all([
    documents(user.id), getCachedNotesPageDataForUser(user.id), getSupabaseAppSettings(user.id).catch(() => null),
  ]);
  const materialById = new Map(materials.map((material) => [material.id, material]));
  const files: NoteFile[] = [
    ...docs.filter((doc) => isNoteDocument(doc.kind) || isCourseFile(doc)).map((doc) => ({
      id: doc.id, title: doc.title, type: "reader" as const, folderId: doc.folderId ?? null,
      pages: doc.pages, kind: doc.kind, owned: Boolean(doc.owned), published: Boolean(doc.published), search: [doc.kind, ...doc.questions.map((question) => question.label)].join(" "),
    })),
    ...guides.map((note) => ({
      id: note.materialId, title: note.materialTitle, type: "guide" as const,
      folderId: materialById.get(note.materialId)?.folderId ?? null, owned: true,
      subject: materialById.get(note.materialId)?.subject ?? undefined,
    })),
    ...lectureNotes.map((note) => ({
      id: note.id, title: note.title, type: "file" as const, folderId: note.folderId, owned: true,
      subject: note.materialId ? materialById.get(note.materialId)?.subject ?? undefined : undefined,
    })),
  ];

  const subjects = studySubjectOptions(planSubjects(settings?.studyPlan?.subjects), files.flatMap(file => file.subject ? [file.subject] : []));
  return (
    <AppShell title="Notes" description="Read and annotate your notes" fullHeight>
      <NotesLibrary key={user.id} owner={user.id} admin={isAdminUser(user)} files={files} folders={folders} subjects={subjects}>
        {children}
      </NotesLibrary>
    </AppShell>
  );
}
