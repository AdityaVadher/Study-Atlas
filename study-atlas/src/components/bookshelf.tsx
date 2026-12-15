import { ResumeNote } from "./reading-position";
import Link from "next/link";
import { documents, paperProgress, questionHref } from "@/lib/reader";
import { solvedQuestion } from "@/lib/reader-types";
import { Completion, ReaderUpload } from "./reader-controls";

export async function Bookshelf({
  userId,
  admin,
  notes = false,
  query = "",
  kind = "",
}: {
  userId: string;
  admin: boolean;
  notes?: boolean;
  query?: string;
  kind?: string;
}) {
  const docs = (await documents(userId)).filter(
    (doc) =>
      (["Module", "Samsung Notes"].includes(doc.kind) === notes ||
        (!notes && !!query)) &&
      (!kind || doc.kind === kind) &&
      [doc.title, doc.kind, ...doc.questions.map((q) => q.label)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const { done, solved } = await paperProgress(userId, docs);
  return (
    <>
      <div>
        <h1 className="headline">
          {notes ? "Notes & modules" : "Exam library"}
        </h1>
        <p className="subtle mt-2">
          {notes
            ? "Read, highlight and write on your PDFs. Your marks are private."
            : "Past papers, MTPs and RTPs. A question counts when every linked card has earned Good or Easy. Manual completion is separate."}
        </p>
      </div>
      {notes && (
        <form
          action="/study/notes"
          className="flex flex-wrap gap-2"
          key={JSON.stringify([query, kind])}
        >
          <input
            aria-label="Find notes"
            className="rounded-xl min-w-0 basis-48 grow border border-current/20 px-3 min-h-11"
            name="find"
            defaultValue={query}
            placeholder="Find a PDF by title"
          />
          <select
            aria-label="PDF type"
            name="kind"
            defaultValue={kind}
            className="tool"
          >
            <option value="">All PDFs</option>
            <option value="Module">Modules</option>
            <option value="Samsung Notes">Samsung Notes</option>
          </select>
          <button className="action">Find</button>
          {(query || kind) && (
            <Link className="tool" href="/study/notes">
              Clear
            </Link>
          )}
        </form>
      )}
      {(notes || !query) && <ReaderUpload admin={admin} notes={notes} />}
      {!docs.length ? (
        <p className="subtle">
          {query || kind
            ? "No matching reader PDFs."
            : notes
              ? "Add your first PDF to begin annotating."
              : "No exam papers yet."}
        </p>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {docs.map((d) => {
            const paper = !["Module", "Samsung Notes"].includes(d.kind);
            const n = d.questions.filter((q) =>
              solvedQuestion(q, solved),
            ).length;
            return (
              <article key={d.id} className="surface grid content-start gap-3">
                <small>
                  {d.kind} · {d.pages} pages ·{" "}
                  {d.published ? "Official" : "Private"}
                </small>
                <h2>
                  <Link
                    className="flex min-h-11 items-center"
                    href={"/study/" + (paper ? "files" : "notes") + "/" + d.id}
                  >
                    {d.title} ↗
                  </Link>
                </h2>
                {!paper && (
                  <ResumeNote owner={userId} id={d.id} pages={d.pages} />
                )}
                {paper && (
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
                          <summary className="py-3">Question index</summary>
                          {d.questions.map((q) => (
                            <Link
                              className="flex items-center text-accent"
                              key={q.label}
                              href={questionHref(d.id, q)}
                            >
                              {solvedQuestion(q, solved) ? "✓ " : ""}
                              {q.label} · p. {q.page} · {q.cards.length} cards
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
        </section>
      )}
    </>
  );
}
