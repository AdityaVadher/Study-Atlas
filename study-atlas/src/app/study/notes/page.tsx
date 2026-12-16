import { redirect } from "next/navigation";
import { NotesHome } from "@/components/notes-home";
import { getCurrentAccountUser } from "@/lib/auth";
import { getNoteResume } from "@/lib/notes-resume";

export const dynamic = "force-dynamic";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const recent = await getNoteResume(user.id);
  return <NotesHome folder={(await searchParams).folder} recent={recent} />;
}
