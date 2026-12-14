import {Bookshelf} from "@/components/bookshelf";
import {isAdminUser} from "@/lib/admin";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { LibraryActions } from "@/components/library-actions";
import { StudyTabs } from "@/components/study-tabs";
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
      <StudyTabs />
      <Bookshelf userId={user.id} admin={isAdminUser(user)} query={query} />
      <section className="min-w-0 rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{searchQuery ? "Search results" : "Other study materials"}</h1>
            {searchQuery ? (
              <p className="mt-1 text-sm font-semibold text-[color:var(--muted)] [overflow-wrap:anywhere]">
                Showing {visibleMaterials.length} other material{visibleMaterials.length === 1 ? "" : "s"} for “{query}”.
              </p>
            ) : null}
          </div>
          {searchQuery ? (
            <Link
              href="/study/files"
              className="no-control-motion inline-flex min-h-11 items-center rounded-full border border-[color:var(--border-strong)] px-4 py-2 text-sm font-bold"
            >
              Clear search
            </Link>
          ) : (
            <a
              href="#add-material"
              className="no-control-motion inline-flex min-h-11 items-center rounded-full bg-[color:var(--nav-active-bg)] px-4 py-2 text-sm font-bold text-[color:var(--foreground)] ring-1 ring-[color:var(--border-strong)]"
            >
              Add material
            </a>
          )}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-6">
          {visibleMaterials.length === 0 ? (
            <p className="rounded-[1.5rem] border border-dashed border-[color:var(--border-strong)] bg-[color:var(--panel)] p-4 text-sm text-[color:var(--muted)]">
              {query
                ? "No study materials match. Try a different title, subject, or keyword."
                : "No other materials yet. Add a textbook, past paper, or question bank to get started."}
            </p>
          ) : null}
          {Array.from(groupedMaterials).map(([folderName, materials]) => (
            <div key={folderName} className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">{folderName}</h2>
                <span className="shrink-0 rounded-full border border-[color:var(--border-soft)] px-3 py-1 text-xs text-[color:var(--muted)]">
                  {materials.length} item{materials.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {materials.map((material) => (
                  <article
                    key={material.id}
                    className="rounded-[1.2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--muted)]">
                      {material.category}
                    </p>
                    <h3 className="mt-2 text-xl font-semibold [overflow-wrap:anywhere]">{material.title}</h3>
                    <p className="mt-2 text-sm text-[color:var(--foreground-soft)] [overflow-wrap:anywhere]">
                      {material.preview}
                    </p>
                    <p className="mt-4 text-xs text-[color:var(--muted)]">
                      {material.wordCount} words
                    </p>
                    <LibraryActions materialId={material.id} />
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section id="add-material" className="min-w-0 scroll-mt-4 rounded-[2rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 sm:p-6">
          <h2 className="text-2xl font-semibold">Add material</h2>
          <div className="mt-5">
            <UploadForm />
          </div>
        </section>

      </div>
    </AppShell>
  );
}
