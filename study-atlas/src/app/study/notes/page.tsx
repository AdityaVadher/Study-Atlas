import { redirect } from "next/navigation";
import { NotesHome } from "@/components/notes-home";
import { getCurrentAccountUser } from "@/lib/auth";
import { readerDb } from "@/lib/reader";

export const dynamic = "force-dynamic";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const { data } = await readerDb()
    .from("notes_position")
    .select("document_id,document_type,page")
    .eq("user_id", user.id)
    .maybeSingle();
  return <NotesHome folder={(await searchParams).folder} position={data} />;
}
