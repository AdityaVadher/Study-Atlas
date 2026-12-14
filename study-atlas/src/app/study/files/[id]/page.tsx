import { redirect, notFound } from "next/navigation";
import { getCurrentAccountUser } from "@/lib/auth";
import { visibleDocuments, paperProgress } from "@/lib/reader";
import { AppShell } from "@/components/app-shell";
import { StudyTabs } from "@/components/study-tabs";
import { Completion } from "@/components/reader-controls";
import { Reader } from "@/components/reader";
import type { Question } from "@/lib/reader-types";

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ question?: string; page?: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const { id } = await params;
  const { data: doc, error } = await visibleDocuments(user.id)
    .eq("id", id)
    .maybeSingle();
  if (error || !doc) notFound();
  const query = await searchParams;
  const q = doc.questions.find((q: Question) => q.label === query.question);
  const page = Number(query.page);
  const start =
    q?.page ??
    (Number.isInteger(page) && page >= 1 && page <= doc.pages ? page : 1);
  const paper = !["Module", "Samsung Notes"].includes(doc.kind);
  const { done } = await paperProgress(user.id, [doc]);
  return (
    <AppShell title={doc.title} description="PDF reader">
      <StudyTabs />
      <div className="flex flex-wrap gap-3 justify-between">
        <h1 className="headline break-words">{doc.title}</h1>
        {paper && <Completion id={id} done={done.has(id)} />}
      </div>
      <Reader
        owner={user.id}
        key={user.id + ":" + id + ":" + start + ":" + q?.label}
        id={id}
        start={start}
        pages={doc.pages}
        question={q?.label}
        top={q?.top}
      />
    </AppShell>
  );
}
