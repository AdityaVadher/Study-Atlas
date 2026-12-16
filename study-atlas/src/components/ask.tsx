"use client";

import { useState } from "react";
import Link from "next/link";
import type { Passage } from "@/lib/evidence";

type Result = {
  answers: Passage[];
  matches: Passage[];
  unavailable: boolean;
};

function Passages({ items }: { items: Passage[] }) {
  return items.map(({ source_label, passage, href }, index) => (
    <figure key={index} className="grid min-w-0 gap-2">
      <figcaption className="text-sm font-semibold">
        {href ? (
          <Link href={href} className="text-[var(--highlight)] underline underline-offset-4">
            {source_label} <span aria-hidden="true">↗</span>
          </Link>
        ) : source_label}
      </figcaption>
      <blockquote className="whitespace-pre-wrap border-l-2 border-[var(--border-strong)] pl-4">
        {passage}
      </blockquote>
    </figure>
  ));
}

export function Ask({ provider }: { provider?: string }) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="grid min-w-0 gap-4 max-w-3xl mx-auto w-full [overflow-wrap:anywhere]">
      <header className="page-heading"><h1 className="headline">Ask AI</h1></header>
      <form
        className="surface grid min-w-0 gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const question = new FormData(event.currentTarget).get("question");
          setBusy(true);
          setResult(undefined);
          setError("");
          try {
            const response = await fetch("/api/ask", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ question }),
            });
            const data = await response.json();
            if (!response.ok) {
              setError(data.error || "Search failed. Try again.");
              return;
            }
            setResult(data);
          } catch {
            setError("Search failed. Check your connection and try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label htmlFor="question" className="font-semibold">
          What would you like to find?
        </label>
        <textarea
          id="question"
          name="question"
          className="min-w-0 w-full"
          placeholder="What are the recognition criteria for a provision?"
          required
          minLength={3}
          maxLength={400}
          rows={4}
          aria-describedby="ask-scope"
          readOnly={busy}
          onChange={() => { setResult(undefined); setError(""); }}
        />
        <small id="ask-scope">
          Searches text in cards, notes and library materials. Handwriting needs a text layer.
        </small>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <small id="ask-disclosure" className="basis-60 grow">
            {provider
              ? "When you ask, your question and matching passages go to " + provider + " to select quotes."
              : "Search only. No question or passage is sent to an AI provider."}
          </small>
          <button className="action" aria-describedby="ask-disclosure" disabled={busy}>
            {busy ? "Searching…" : provider ? "Ask AI" : "Search materials"}
          </button>
        </div>
        {error && <p role="alert">{error} Your question is still here.</p>}
      </form>
      <div aria-live="polite" aria-busy={busy} className="grid min-w-0 gap-4 empty:hidden">
        {result && (
          <>
            {!!result.answers.length && (
              <section className="surface grid min-w-0 gap-3">
                <h2>Verified quotes</h2>
                <small>These words match the source text. Check the context before using them.</small>
                <Passages items={result.answers} />
              </section>
            )}
            {!!result.matches.length && (
              <section className="surface grid min-w-0 gap-3">
                <h2>Related passages</h2>
                <small>
                  {!provider ? "Search matches only." : result.unavailable
                    ? "AI is unavailable. These are search matches only."
                    : "These passages match search terms, not necessarily the answer."}
                </small>
                <Passages items={result.matches} />
              </section>
            )}
            {!result.matches.length && !result.answers.length && (
              <section className="surface grid gap-2">
                <h2>No matching passages</h2>
                <p>Try a phrase from the chapter, or check that the document has searchable text.</p>
              </section>
            )}
          </>
        )}
      </div>
    </section>
  );
}
