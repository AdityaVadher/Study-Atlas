import "server-only";
import { z } from "zod";
import { getCachedNotesPageDataForUser } from "./materials";
import { readerDb, visibleDocuments } from "./reader";
import { isNoteDocument } from "./reader-types";

const savedPosition = z.object({
  document_id: z.uuid(),
  document_type: z.enum(["reader", "guide", "file"]),
  page: z.int().positive(),
});

export type NoteResume = { href: string; title: string; page: number | null; subject?: string };

// A saved position is a hint, not permission to read a document.
export async function getNoteResume(userId: string): Promise<NoteResume | null> {
  try {
    const { data, error } = await readerDb()
      .from("notes_position")
      .select("document_id,document_type,page")
      .eq("user_id", userId)
      .maybeSingle();
    const position = savedPosition.safeParse(data);
    if (error || !position.success) return null;
    const { document_id: id, document_type: type, page } = position.data;
    if (type === "reader") {
      const { data: doc, error } = await visibleDocuments(userId)
        .eq("id", id)
        .maybeSingle();
      if (
        error || !doc || !isNoteDocument(doc.kind) ||
        (!doc.published && doc.owner_id !== userId) ||
        !Number.isSafeInteger(doc.pages) || page > doc.pages
      ) return null;
      return { href: `/study/notes/${id}?page=${page}`, title: doc.title, page };
    }
    if (page !== 1) return null;
    // Only offer existing notebooks/files that the Notes route can actually open.
    const { guides, lectureNotes, materials } = await getCachedNotesPageDataForUser(userId);
    const file = type === "file" ? lectureNotes.find((note) => note.id === id) : undefined;
    const title = type === "guide"
      ? guides.find((note) => note.materialId === id)?.materialTitle
      : file?.title;
    const subject = materials.find((material) => material.id === (type === "guide" ? id : file?.materialId))?.subject ?? undefined;
    return title ? { href: `/study/notes/existing/${type}/${id}`, title, page: null, subject } : null;
  } catch {
    // Missing history or unavailable storage must not block today's plan.
    return null;
  }
}
