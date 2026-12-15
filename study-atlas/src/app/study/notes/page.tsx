import { redirect } from "next/navigation";
import { getCurrentAccountUser } from "@/lib/auth";
import { getCachedNotesPageDataForUser } from "@/lib/materials";
import { readerDb, visibleDocuments } from "@/lib/reader";
import { isNoteDocument } from "@/lib/reader-types";

export const dynamic = "force-dynamic";
export default async function NotesPage({ searchParams }: {
  searchParams: Promise<{ closed?: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  if ((await searchParams).closed !== "1") {
    const { data: position } = await readerDb().from("notes_position")
      .select("document_id,document_type,page").eq("user_id", user.id).maybeSingle();
    if (position?.document_type === "reader") {
      const { data: note } = await visibleDocuments(user.id).eq("id", position.document_id).maybeSingle();
      if (note && isNoteDocument(note.kind) && position.page <= note.pages) {
        redirect(`/study/notes/${note.id}?page=${position.page}`);
      }
    }
    if (position?.document_type === "guide" || position?.document_type === "file") {
      const { guides, lectureNotes } = await getCachedNotesPageDataForUser(user.id);
      const id = position.document_id;
      const exists = position.document_type === "guide"
        ? guides.some((guide) => guide.materialId === id)
        : lectureNotes.some((note) => note.id === id);
      if (exists) redirect(`/study/notes/existing/${position.document_type}/${id}`);
    }
  }

  return (
    <div className="grid flex-1 place-content-center px-4 text-center">
      <h1 className="headline">Notes</h1>
      <p className="subtle mt-2">Open a note from Folders or use Add Note.</p>
    </div>
  );
}
