import {Bookshelf} from "@/components/bookshelf";
import {isAdminUser} from "@/lib/admin";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { LibraryActions } from "@/components/library-actions";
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
  const [data] = await Promise.all([
    timed("page.library.totalData", () => getCachedLibraryPageDataForUser(user.id)),

  ]);
  const activeProvider =
    data.llm.providers.find((provider) => provider.provider === data.llm.provider)?.label ?? "LLM";
  const search = (await searchParams)?.search;
  const query = (Array.isArray(search) ? search[0] : search)?.trim() ?? "";
  const searchQuery = query.toLowerCase();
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

  return (
    <AppShell
      title="Book database and exam intelligence."
      description="Keep your source material in one place and let the app surface which topics deserve a second look."
      searchQuery={query}
      badge={data.llm.connected ? `${activeProvider} ready · ${data.llm.model}` : "Local mode"}
    >
      <Bookshelf userId={user.id} admin={isAdminUser(user)} query={query} />
      <section className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{searchQuery ? "Search results" : "Study materials"} <small>{visibleMaterials.length}</small></h2>
          {searchQuery ? (
            <Link
              href="/study/files"
              className="no-control-motion inline-flex min-h-11 items-center rounded-full border border-[color:var(--border-strong)] px-4 py-2 text-sm font-bold"
            >
              Clear search
            </Link>
          ) : null}
        </div>
        {!searchQuery && <details className="surface mt-3" id="add-material">
          <summary className="font-semibold">Add material</summary>
          <div className="mt-4"><UploadForm /></div>
        </details>}
        <div className="mt-5 grid grid-cols-1 gap-6">
          {visibleMaterials.length === 0 ? (
            <p className="rounded-[1.5rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-4 text-sm text-[color:var(--muted)]">
              {query
                ? "No study materials match. Try a different title, subject, or keyword."
                : "Add a textbook or question bank above."}
            </p>
          ) : null}
          {Array.from(groupedMaterials).map(([folderName, materials]) => (
            <div key={folderName} className="material-list">
              <h3 className="mb-2 text-sm font-semibold">{folderName} · {materials.length}</h3>
              {materials.map(material => (
                <article key={material.id}>
                  <div className="min-w-0">
                    <strong>{material.title}</strong>
                    <small className="block">{material.category} · {material.wordCount} words</small>
                    {material.preview && <details className="mt-2 text-sm"><summary>Preview</summary><p>{material.preview}</p></details>}
                  </div>
                  <LibraryActions materialId={material.id}/>
                </article>
              ))}
            </div>
          ))}
        </div>
      </section>

    </AppShell>
  );
}
