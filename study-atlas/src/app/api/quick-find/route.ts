import { getCurrentAccountUser } from "@/lib/auth";
import { getCachedNotesPageDataForUser } from "@/lib/materials";
import { documents } from "@/lib/reader";
import { isNoteDocument } from "@/lib/reader-types";
import { getNoteResume } from "@/lib/notes-resume";

// Only fetch the title index on demand; never send document text or signed URLs.
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const user = await getCurrentAccountUser();
  if (!user) return Response.json([], { status: 401, headers });
  const [docs, { guides, lectureNotes, folders }, recent] = await Promise.all([
    documents(user.id),
    getCachedNotesPageDataForUser(user.id),
    getNoteResume(user.id),
  ]);
  const items = [
    ...folders.map((f) => ({
      title: f.name,
      kind: "Folder",
      href: "/study/notes?folder=" + encodeURIComponent(f.id),
    })),
    ...docs.map((doc) => ({
      title: doc.title,
      kind: isNoteDocument(doc.kind) ? "Note" : "Paper",
      href:
        (isNoteDocument(doc.kind) ? "/study/notes/" : "/study/files/") + doc.id,
    })),
    ...guides.map((g) => ({
      title: g.materialTitle,
      kind: "Notebook",
      href: "/study/notes/existing/guide/" + g.materialId,
    })),
    ...lectureNotes.map((f) => ({
      title: f.title,
      kind: "File",
      href: "/study/notes/existing/file/" + f.id,
    })),
  ];
  if (recent) {
    const i = items.findIndex(
      (item) => item.href === recent.href.split("?")[0],
    );
    if (i >= 0) {
      items.splice(i, 1);
      items.unshift({
        title: recent.title,
        kind: recent.page ? "Page " + recent.page : "Continue",
        href: recent.href,
      });
    }
  }
  return Response.json(items, { headers });
}
