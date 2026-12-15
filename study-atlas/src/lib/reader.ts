import "server-only";
import { createSupabaseAdminClient } from "./supabase";
import type { DocumentInfo, Question } from "./reader-types";

export function readerDb() {
  const db = createSupabaseAdminClient();
  if (!db) throw new Error("Storage is unavailable");
  return db;
}
export function visibleDocuments(userId: string) {
  return readerDb()
    .from("reader_documents")
    .select("id,title,kind,questions,pages,published,owner_id,folder_id,background")
    .or("published.eq.true,owner_id.eq." + userId);
}
export async function documents(userId: string) {
  const result: DocumentInfo[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await visibleDocuments(userId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    result.push(
      ...data.map(({ id, title, published, pages, questions, kind, owner_id, folder_id }) => ({
        id,
        title,
        published,
        pages,
        questions,
        kind,
        owned: owner_id === userId,
        folderId: owner_id === userId ? folder_id : null,
      })),
    );
    if (data.length < 500) return result;
  }
}
export async function sourceLinks(userId: string) {
  const links: Record<string, { href: string; label: string }[]> = {};
  for (const doc of await documents(userId)) {
    for (const q of doc.questions)
      for (const id of q.cards) {
        (links[id] ??= []).push({
          href: questionHref(doc.id, q),
          label: doc.title + " · " + q.label + " · p. " + q.page,
        });
      }
  }
  return links;
}
export function questionHref(id: string, q: Question) {
  return "/study/files/" + id + "?question=" + encodeURIComponent(q.label);
}
export async function paperProgress(userId: string, docs: DocumentInfo[]) {
  const db = readerDb();
  const done = new Set<string>(),
    solved = new Set<string>();
  const ids = [
    ...new Set(docs.flatMap((d) => d.questions.flatMap((q) => q.cards))),
  ];
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await db.rpc("solved_reader_cards", {
      student: userId,
      ids: ids.slice(i, i + 500),
    });
    if (error) throw error;
    for (const row of data) solved.add(row.card_id);
  }
  for (let i = 0; i < docs.length; i += 100) {
    const { data, error } = await db
      .from("reader_marks")
      .select("document_id,value")
      .eq("user_id", userId)
      .eq("page", 0)
      .in(
        "document_id",
        docs.slice(i, i + 100).map((d) => d.id),
      );
    if (error) throw error;
    for (const row of data) if (row.value === true) done.add(row.document_id);
  }
  return { done, solved };
}
