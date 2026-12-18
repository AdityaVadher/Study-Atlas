"use client";

import "./mcq-body.css";
import { acceptedOptions, isAnyAnswerAccepted, isCorrectOption } from "@/lib/exam-answer";
import type { StudyCardRecord } from "@/lib/types";

const letters = ["a", "b", "c", "d", "e", "f"];

/** An MCQ on the card face: tapping an option marks it and reveals the answer. */
export function McqBody({ card, chosen, revealed, disabled, onChoose, questionId }: {
  card: StudyCardRecord;
  chosen: string | null;
  revealed: boolean;
  disabled: boolean;
  onChoose: (letter: string) => void;
  questionId: string;
}) {
  const mcq = card.mcq;
  if (!mcq) return null;
  const anyAnswer = isAnyAnswerAccepted(mcq.correctOption);
  const accepted = acceptedOptions(mcq.correctOption);
  const names = accepted.map(letter => `(${letter})`).join(" or ");
  return (
    <div className="mcq-body">
      {mcq.caseBody && (
        <details className="mcq-case">
          <summary>Case scenario{mcq.caseTitle ? " · " + mcq.caseTitle : ""}</summary>
          <p>{mcq.caseBody}</p>
        </details>
      )}
      <p id={questionId} className="mcq-question">{card.prompt}</p>
      <div className="mcq-options" role="group" aria-labelledby={questionId}>
        {mcq.options.map((text, index) => {
          const letter = letters[index] ?? String(index + 1);
          const right = revealed && (anyAnswer || accepted.includes(letter));
          const wrong = revealed && chosen === letter && !right;
          return (
            <button key={letter} type="button" className="mcq-option" disabled={revealed || disabled}
              data-state={right ? "correct" : wrong ? "wrong" : undefined} onClick={() => onChoose(letter)}>
              <span className="mcq-letter">{letter}</span>
              <span className="mcq-text">{text}</span>
              {right && <span className="mcq-flag">{chosen === letter ? "Correct" : "Answer"}</span>}
              {wrong && <span className="mcq-flag">Your pick</span>}
            </button>
          );
        })}
      </div>
      {revealed && (
        <p className="mcq-result" role="status">
          {anyAnswer ? "ICAI gave marks for any answer." :
            !chosen ? `Answer: ${names}.` :
            isCorrectOption(mcq.correctOption, chosen) ? "Correct. Now grade how well you knew it." :
            `Not quite. The answer is ${names}.`}
        </p>
      )}
      {revealed && mcq.paperHref && <a className="tool" href={mcq.paperHref} target="_blank" rel="noopener">Open paper ↗</a>}
    </div>
  );
}
