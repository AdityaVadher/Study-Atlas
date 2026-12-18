import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect, notFound } from "next/navigation";
import { getCurrentAccountUser } from "@/lib/auth";
import { visibleDocuments, paperProgress } from "@/lib/reader";
import { AppShell } from "@/components/app-shell";
import { Completion } from "@/components/reader-controls";
import { Reader } from "@/components/reader";
import { isNoteDocument, type Question } from "@/lib/reader-types";

export type DocumentPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ question?: string; page?: string; search?: string }>;
};

export async function DocumentView({
  params,
  searchParams,
  workspace = false,
}: DocumentPageProps & { workspace?: boolean }) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const { id } = await params;
  const { data: doc, error } = await visibleDocuments(user.id)
    .eq("id", id)
    .maybeSingle();
  if (error || !doc) notFound();
  const query = await searchParams;
  const q = doc.questions.find((q: Question) => q.label === query.question);
  const search = typeof query.search === "string" ? query.search.trim() : "";
  const page = Number(query.page);
  const start =
    q?.page ??
    (Number.isInteger(page) && page >= 1 && page <= doc.pages ? page : 1);
  const paper = !isNoteDocument(doc.kind);
  const done = paper && (await paperProgress(user.id, [doc])).done.has(id);
  const content = (
    <>
      {!workspace && (
        <Link className="tool ghost justify-self-start" prefetch={false}
          href={search ? "/study/files?search=" + encodeURIComponent(search) : "/study/files"}>
          <ArrowLeft size={17} /> {search ? "Back to results" : "Back to Library"}
        </Link>
      )}
      <div className={workspace ? "flex flex-wrap items-center justify-between gap-2" : "page-heading"}>
        <h1 className={workspace ? "sr-only" : "headline"}>{doc.title}</h1>
        {paper && <Completion id={id} done={done} />}
      </div>
      <Reader
        owner={user.id}
        key={user.id + ":" + id + ":" + start + ":" + q?.label}
        id={id}
        start={start}
        pages={doc.pages}
        title={doc.title}
        question={q?.label}
        top={q?.top}
        fullHeight={workspace}
        handwritten={doc.kind === "Handwritten"}
        initialBackground={doc.kind === "Handwritten" ? doc.background : undefined}
      />
    </>
  );
  if (workspace) return content;

  return (
    <AppShell title={doc.title} description="PDF reader" searchQuery={search}>
      {content}
    </AppShell>
  );
}
