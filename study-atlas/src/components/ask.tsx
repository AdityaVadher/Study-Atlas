"use client";
import { useState } from "react";
import Link from "next/link";
import type { Passage } from "@/lib/evidence";
export function Ask({ provider }: { provider?: string }) {
  const [result, setResult] = useState<{
    answers: Passage[];
    matches: Passage[];
    unavailable: boolean;
  }>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="grid gap-6 max-w-3xl mx-auto w-full py-6">
      <h1 className="headline">Ask AI</h1>
      <form
        className="surface grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const question = new FormData(event.currentTarget).get("question");
          setBusy(true);
          setResult(undefined);
          setStatus("Searching your materials…");
          try {
            const response = await fetch("/api/ask", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ question }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            setResult(data);
            setStatus("");
          } catch (e) {
            setStatus(e instanceof Error ? e.message : "Please retry.");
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
          placeholder="What are the recognition criteria for a provision?"
          required
          minLength={3}
          maxLength={400}
          rows={4}
        />
        <small>
          Search your flashcards, library, notes and published materials.
          Handwriting needs a text layer.{" "}
          {provider
            ? "Your question and matching passages are sent to " +
              provider +
              " to select quotes."
            : "No AI provider connected. Search can still find excerpts."}
        </small>
        <button className="action justify-self-end" disabled={busy}>
          Ask AI
        </button>
      </form>
      <p role="status">{status}</p>
      {result && (
        <article className="surface grid gap-4">
          <h2>
            {result.answers.length
              ? "Answer from your sources"
              : result.unavailable
                ? "AI unavailable. Showing search matches only."
                : "I couldn’t verify an answer from your materials."}
          </h2>
          {!!result.matches.length && <p>Related passages for review</p>}
          {[...result.answers, ...result.matches].map((p, i) => (
            <div key={i} className="grid gap-2">
              <blockquote className="whitespace-pre-wrap border-l-2 border-accent pl-4">
                {p.passage}
              </blockquote>
              {p.href ? (
                <Link href={p.href} className="text-accent font-semibold">
                  {p.source_label} ↗
                </Link>
              ) : (
                <small>{p.source_label}</small>
              )}
            </div>
          ))}
        </article>
      )}
    </section>
  );
}
