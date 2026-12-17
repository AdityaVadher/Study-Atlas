import "./folio-library.css";
import { ResumeNote } from "./reading-position";
import Link from "next/link";
import { paperProgress, questionHref } from "@/lib/reader";
import { type DocumentInfo, solvedQuestion } from "@/lib/reader-types";
import { Completion } from "./reader-controls";
import { PaperCourseTree, type PaperGroup } from "./paper-course-tree";
import { courseTitle, partitionCourseFiles } from "@/lib/course-notes";
import { allPaperKeys } from "@/lib/study-subjects";

export async function Bookshelf({
  userId,
  docs,
  papers = false,
  query,
}: {
  userId: string;
  docs: DocumentInfo[];
  papers?: boolean;
  query: string;
}) {
  const { done, solved } = await paperProgress(userId, papers ? docs : []);
  const indexed = papers && docs.some((doc) => doc.questions.some((q) => q.cards.length));
  const search = papers && query ? "search=" + encodeURIComponent(query) : "";
  const heading = papers ? "paper-heading" : "notes-heading";
  const paperRow = (d: DocumentInfo, label: string) => {
    const n = d.questions.filter((q) => solvedQuestion(q, solved)).length;
    return (
      <div className="paper-row" data-done={done.has(d.id) || undefined}>
        <div className="paper-row-main">
          <Link className="paper-row-title" href={"/study/files/" + d.id + (search ? "?" + search : "")}>{label}</Link>
          <small>
            {d.pages} {d.pages === 1 ? "page" : "pages"}
            {!d.published && " · Private"}
            {d.questions.length > 0 && " · " + n + " / " + d.questions.length + " solved"}
          </small>
        </div>
        <Completion id={d.id} done={done.has(d.id)} compact />
        {d.questions.length > 0 && (
          <details className="paper-row-index">
            <summary>Question index</summary>
            {d.questions.map((q) => (
              <Link className="flex min-h-11 items-center text-accent" key={q.label}
                href={questionHref(d.id, q) + (search ? "&" + search : "")}>
                {solvedQuestion(q, solved) ? "✓ " : ""}
                {q.label} · p. {q.page} · {q.cards.length} {q.cards.length === 1 ? "card" : "cards"}
              </Link>
            ))}
          </details>
        )}
      </div>
    );
  };
  const split = papers ? partitionCourseFiles(docs, allPaperKeys) : null;
  const groups: PaperGroup[] = split ? split.tree.map((group) => ({
    subject: group.subject,
    total: group.total,
    done: group.branches.reduce((sum, b) => sum + b.files.filter((d) => done.has(d.id)).length, 0),
    branches: group.branches.map((branch) => ({
      id: branch.id,
      label: branch.label,
      done: branch.files.filter((d) => done.has(d.id)).length,
      rows: branch.files.map((d) => ({ id: d.id, node: paperRow(d, courseTitle(d.title)?.rest ?? d.title) })),
    })),
  })) : [];
  return (
    <section className="min-w-0 grid gap-3" aria-labelledby={heading}>
      <h2 id={heading} className="text-2xl">
        {papers ? "Exam papers" : "Notes"} <small>{docs.length}</small>
      </h2>
      {indexed && <small className="subtle">A question counts as solved when all its linked cards earn Good or Easy.</small>}
      {split && (
        <>
          {!!groups.length && <PaperCourseTree groups={groups} owner={userId} filtering={!!query} />}
          {!!split.rest.length && (
            <div className="paper-tree">
              <div className="paper-subject">
                <section className="paper-branch" aria-label="Other papers">
                  <h4>Other papers <small>{split.rest.length}</small></h4>
                  <ul>{split.rest.map((d) => <li key={d.id}>{paperRow(d, d.title)}</li>)}</ul>
                </section>
              </div>
            </div>
          )}
        </>
      )}
      {!split && <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {docs.map((d) => {
          const n = d.questions.filter((q) =>
            solvedQuestion(q, solved),
          ).length;
          return (
            <article key={d.id} className="surface folio-row grid min-w-0 grid-cols-1 content-start gap-3 [overflow-wrap:anywhere]">
              <small>
                {d.kind} · {d.pages} {d.pages === 1 ? "page" : "pages"} ·{" "}
                {d.published ? "Official" : "Private"}
              </small>
              <h3>
                <Link
                  className="flex min-h-11 items-center"
                  href={"/study/" + (papers ? "files" : "notes") + "/" + d.id + (search ? "?" + search : "")}
                >
                  {d.title} ↗
                </Link>
              </h3>
              {!papers && (
                <ResumeNote owner={userId} id={d.id} pages={d.pages} />
              )}
              {papers && (
                <>
                  {d.questions.length ? (
                    <div>
                      <progress
                        aria-label="Questions solved"
                        value={n}
                        max={d.questions.length}
                      />
                      <small>
                        {n} / {d.questions.length} indexed questions solved
                        via cards
                      </small>
                      <details>
                        <summary>Question index</summary>
                        {d.questions.map((q) => (
                          <Link
                            className="flex min-h-11 items-center text-accent"
                            key={q.label}
                            href={questionHref(d.id, q) + (search ? "&" + search : "")}
                          >
                            {solvedQuestion(q, solved) ? "✓ " : ""}
                            {q.label} · p. {q.page} · {q.cards.length} {q.cards.length === 1 ? "card" : "cards"}
                          </Link>
                        ))}
                      </details>
                    </div>
                  ) : (
                    <small>No question map yet</small>
                  )}
                  <Completion id={d.id} done={done.has(d.id)} />
                </>
              )}
            </article>
          );
        })}
      </div>}
    </section>
  );
}
