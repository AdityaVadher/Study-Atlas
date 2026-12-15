import { notFound, redirect } from "next/navigation";
import { NotesWorkspace } from "@/components/notes-workspace";
import { getCurrentAccountUser } from "@/lib/auth";
import { getCachedNotesPageDataForUser } from "@/lib/materials";

export default async function ExistingNotePage({ params }: {
  params: Promise<{ type: string; id: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const { id, type } = await params;
  if (type !== "guide" && type !== "file") notFound();
  const { guides, lectureNotes } = await getCachedNotesPageDataForUser(user.id);
  const activeGuide = type === "guide" ? guides.find((guide) => guide.materialId === id) : undefined;
  const activeLecture = type === "file" ? lectureNotes.find((note) => note.id === id) : undefined;
  if (!activeGuide && !activeLecture) notFound();

  return <NotesWorkspace key={type + ":" + id} activeGuide={activeGuide} activeLecture={activeLecture} />;
}
