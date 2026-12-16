import { Bookshelf } from "@/components/bookshelf";
import { isAdminUser } from "@/lib/admin";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { LibraryActions } from "@/components/library-actions";
import { ReaderUpload } from "@/components/reader-controls";
import { documents } from "@/lib/reader";
import { isNoteDocument } from "@/lib/reader-types";
import { UploadForm } from "@/components/upload-form";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Library",
  description: "Manage private textbooks, past papers, PDFs, folders, and uploaded study material.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function LibraryPage({
  searchParams,
}: {
  searchParams?: Promise<{ search?: string | string[] }>;
}) {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedLibraryPageDataForUser } = await import("@/lib/materials");
  const [data, docs] = await Promise.all([
    timed("page.library.totalData", () => getCachedLibraryPageDataForUser(user.id)),
    documents(user.id),
  ]);
  const search = (await searchParams)?.search;
  const query = (Array.isArray(search) ? search[0] : search)?.trim() ?? "";
  const searchQuery = query.toLowerCase();
  const matches = searchQuery
    ? docs.filter((doc) => [doc.title, doc.kind, ...doc.questions.map((q) => q.label)]
        .join(" ").toLowerCase().includes(searchQuery))
    : docs;
  const papers = matches.filter((doc) => !isNoteDocument(doc.kind));
  const notes = searchQuery ? matches.filter((doc) => isNoteDocument(doc.kind)) : [];
  const visibleMaterials = searchQuery
    ? data.materials.filter((material) =>
        [
          material.title,
          material.subject,
          material.category,
          material.folderName,
          material.fileName,
          material.preview,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(searchQuery),
      )
    : data.materials;
  const groupedMaterials = new Map<string, typeof visibleMaterials>();
  for (const material of visibleMaterials) {
    const folderName = material.folderName ?? "Unfiled";
    const materials = groupedMaterials.get(folderName) ?? [];
    materials.push(material);
    groupedMaterials.set(folderName, materials);
  }

  const total = papers.length + notes.length + visibleMaterials.length;
  return (
    <AppShell title="Library" description="Exam papers and study materials" searchQuery={query}>
      <header className="page-heading">
        <h1 className="headline">Library</h1>
        {query && <Link href="/study/files" className="tool">Clear search</Link>}
      </header>
      {query ? (
        <p role="status" className="text-sm [overflow-wrap:anywhere]">
          {total ? `${total} ${total === 1 ? "result" : "results"} for “${query}”` :
            `No results for “${query}”. Try a title, subject or question label.`}
        </p>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2">
          <ReaderUpload admin={isAdminUser(user)} notes={false} owner={user.id} />
          <details className="surface min-w-0" id="add-material">
            <summary className="min-h-11 cursor-pointer font-semibold">
              <span>Add material</span>
              <small className="subtle block font-normal">Turn a file or pasted text into a notebook by subject.</small>
            </summary>
            <div className="mt-4"><UploadForm /></div>
          </details>
        </div>
      )}
      {!!papers.length && <Bookshelf userId={user.id} docs={papers} query={query} papers />}
      {!!notes.length && <Bookshelf userId={user.id} docs={notes} query={query} />}
      {!query && !papers.length && (
        <p className="subtle">No exam papers yet. Add an exam PDF to read and mark up its pages.</p>
      )}
      {(!query || visibleMaterials.length > 0) && (
        <section className="min-w-0" aria-labelledby="material-heading">
          <h2 id="material-heading" className="text-xl font-semibold">Study materials <small>{visibleMaterials.length}</small></h2>
          <div className="mt-3 grid grid-cols-1 gap-6">
            {!visibleMaterials.length && <p className="subtle">No study materials yet. Add a chapter or a question bank to create your first notebook.</p>}
            {Array.from(groupedMaterials).map(([folderName, materials]) => (
              <div key={folderName} className="material-list [overflow-wrap:anywhere]">
                <h3 className="mb-2 text-sm font-semibold">{folderName} · {materials.length}</h3>
                {materials.map(material => (
                  <article key={material.id}>
                    <div className="min-w-0">
                      <strong id={"material-" + material.id}>{material.title}</strong>
                      <small className="block">
                        {material.category.replaceAll("-", " ")}
                        {material.wordCount > 0 && " · " + material.wordCount.toLocaleString("en-IN") + " words"}
                      </small>
                      {material.preview && <details className="mt-2 text-sm"><summary>Preview</summary><p>{material.preview}</p></details>}
                    </div>
                    <LibraryActions materialId={material.id} title={material.title} />
                  </article>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
