"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { acceptedOptions, isAnyAnswerAccepted, isCorrectOption } from "@/lib/exam-answer";
import type { ChapterQuestions, ExamQuestion } from "@/lib/exam-questions";

const letters = ["a", "b", "c", "d", "e", "f"];

function Descriptive({ question }: { question: ExamQuestion }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <article className="questions-item">
      <header>
        <span className="questions-source">
          {question.sourceLabel}
          {question.number ? ` · Q${question.number}` : ""}
        </span>
        {question.topic ? <span className="questions-topic">{question.topic}</span> : null}
      </header>
      <p className="questions-body">{question.body}</p>
      <div className="questions-actions">
        <button type="button" className="questions-button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
          {open ? "Hide answer" : "Show answer"}
        </button>
        {question.paperHref ? (
          <Link className="questions-link" href={question.paperHref}>
            Open paper
          </Link>
        ) : question.sourceUrl ? (
          <a className="questions-link" href={question.sourceUrl} target="_blank" rel="noopener noreferrer">
            Original paper
          </a>
        ) : null}
      </div>
      <div id={panel} hidden={!open} className="questions-answer">
        {question.answer ? question.answer : "No answer was published for this question."}
      </div>
    </article>
  );
}

function Mcq({ question }: { question: ExamQuestion }) {
  const name = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const accepted = acceptedOptions(question.correctOption);
  const anyAnswer = isAnyAnswerAccepted(question.correctOption);
  const correct = chosen !== null && isCorrectOption(question.correctOption, chosen);

  return (
    <fieldset className="questions-item questions-mcq">
      <legend>
        <span className="questions-source">
          {question.sourceLabel}
          {question.number ? ` · Q${question.number}` : ""}
        </span>
      </legend>
      <p className="questions-body">{question.body}</p>
      <div className="questions-options">
        {question.options.map((text, index) => {
          const letter = letters[index] ?? String(index + 1);
          const isAccepted = revealed && (anyAnswer || accepted.includes(letter));
          const isWrongPick = revealed && chosen === letter && !isAccepted;
          return (
            <label
              key={letter}
              className="questions-option"
              data-state={isAccepted ? "correct" : isWrongPick ? "wrong" : undefined}
            >
              <input
                type="radio"
                name={name}
                value={letter}
                checked={chosen === letter}
                disabled={revealed}
                onChange={() => setChosen(letter)}
              />
              <span className="questions-letter">({letter})</span>
              <span className="questions-option-text">{text}</span>
              {isAccepted ? <span className="questions-flag">Correct</span> : null}
              {isWrongPick ? <span className="questions-flag">Your answer</span> : null}
            </label>
          );
        })}
      </div>
      <div className="questions-actions">
        {!revealed ? (
          <button type="button" className="questions-button" disabled={chosen === null} onClick={() => setRevealed(true)}>
            Check answer
          </button>
        ) : (
          <button
            type="button"
            className="questions-button"
            onClick={() => {
              setRevealed(false);
              setChosen(null);
            }}
          >
            Try again
          </button>
        )}
        {question.paperHref ? (
          <Link className="questions-link" href={question.paperHref}>
            Open paper
          </Link>
        ) : question.sourceUrl ? (
          <a className="questions-link" href={question.sourceUrl} target="_blank" rel="noopener noreferrer">
            Original paper
          </a>
        ) : null}
      </div>
      <p className="questions-result" role="status" aria-live="polite">
        {revealed
          ? anyAnswer
            ? "ICAI gave marks for any answer to this question."
            : correct
              ? "Correct."
              : `Not quite. Accepted: ${accepted.map((letter) => `(${letter})`).join(" or ") || "not recorded"}.`
          : ""}
      </p>
    </fieldset>
  );
}

export function QuestionsChapter({ data }: { data: ChapterQuestions }) {
  const descriptive = data.questions.filter((question) => question.kind === "descriptive");
  const mcqs = data.questions.filter((question) => question.kind === "mcq");
  const [tab, setTab] = useState<"descriptive" | "mcq">(descriptive.length || !mcqs.length ? "descriptive" : "mcq");
  const base = useId();

  const caseById = new Map(data.cases.map((item) => [item.id, item]));
  const groups: { caseId: string | null; items: ExamQuestion[] }[] = [];
  for (const question of mcqs) {
    const last = groups[groups.length - 1];
    if (last && last.caseId === question.caseId) last.items.push(question);
    else groups.push({ caseId: question.caseId, items: [question] });
  }

  const tabs = [
    { id: "descriptive" as const, label: "Past-paper questions", count: descriptive.length },
    { id: "mcq" as const, label: "MCQs", count: mcqs.length },
  ];

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = tab === "descriptive" ? "mcq" : "descriptive";
    setTab(next);
    document.getElementById(`${base}-${next}`)?.focus();
  }

  return (
    <div className="questions-chapter">
      <div role="tablist" aria-label="Question type" className="questions-tabs" onKeyDown={onKeyDown}>
        {tabs.map((item) => (
          <button
            key={item.id}
            id={`${base}-${item.id}`}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            aria-controls={`${base}-panel`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => setTab(item.id)}
          >
            {item.label} <span className="questions-count">{item.count}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${tab}`} className="questions-panel">
        {tab === "descriptive" ? (
          descriptive.length ? (
            descriptive.map((question) => <Descriptive key={question.id} question={question} />)
          ) : (
            <p className="questions-empty">No past-paper questions in this chapter.</p>
          )
        ) : mcqs.length ? (
          groups.map((group, index) => {
            const scenario = group.caseId ? caseById.get(group.caseId) : undefined;
            return (
              <section key={`${group.caseId ?? "none"}-${index}`} className="questions-group">
                {scenario ? (
                  <div className="questions-case">
                    {scenario.title ? <h3>{scenario.title}</h3> : null}
                    <p className="questions-body">{scenario.body}</p>
                  </div>
                ) : null}
                {group.items.map((question) => (
                  <Mcq key={question.id} question={question} />
                ))}
              </section>
            );
          })
        ) : (
          <p className="questions-empty">No MCQs in this chapter.</p>
        )}
      </div>
    </div>
  );
}
