#!/usr/bin/env node
// Converts the CA Final flashcard data (cards.json and book.json per subject) into the official
// deck CSVs that /admin accepts. Card IDs become card_key, so re-uploading updates cards in place.
//
// Usage: node scripts/ca-final-deck.mjs <data-dir> <output-dir>  (writes one CSV per paper)
// <data-dir> holds cards.json and book.json for Audit, plus afm/, dt/, fr/, idt/ and ibs/ folders.
// Keep the data and the CSV outside Git.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Folder, code and name for each paper, in exam order. Names match study-plan.ts. */
export const caFinalSubjects = [
  { dir: "fr", code: "FR", name: "Financial Reporting" },
  { dir: "afm", code: "AFM", name: "Advanced Financial Management" },
  { dir: "", code: "AUDIT", name: "Advanced Auditing, Assurance and Professional Ethics" },
  { dir: "dt", code: "DT", name: "Direct Tax Laws and International Taxation" },
  { dir: "idt", code: "IDT", name: "Indirect Tax Laws" },
  { dir: "ibs", code: "IBS", name: "Integrated Business Solutions" },
];

const header = [
  "subject_code",
  "subject_name",
  "chapter_number",
  "chapter_title",
  "card_key",
  "topic",
  "question",
  "answer",
  "explanation",
  "source_page",
];

/** Flashcards show plain text, so drop Markdown emphasis and turn table rows into readable lines. */
export function plainText(markdown) {
  return String(markdown ?? "")
    .split("\n")
    .filter((line) => !/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line))
    .map((line) =>
      /^\s*\|.*\|\s*$/.test(line)
        ? line
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((cell) => cell.trim())
            .filter(Boolean)
            .join(" · ")
        : line,
    )
    .join("\n")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .trim();
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 'exam' when a card cites a past paper, RTP or MTP; every other kit card comes from the study material. */
export function sourceKind(card) {
  return (card.src ?? []).some((ref) => /^(RTP|MTP|Exam)\b/.test(ref)) ? "exam" : "textbook";
}

/** Rows for one subject. `book` maps card IDs to their study material passages. */
export function subjectRows(subject, data, book = {}) {
  const titles = new Map((data.chapters ?? []).map((chapter) => [chapter.n, chapter.title]));
  return (data.cards ?? []).map((card) => {
    const passage = (book[card.id] ?? [])[0];
    const from = passage?.pp?.[0];
    const label = passage?.pl?.[0];
    const source = passage ? `Source: ${passage.s}${label ? `, p. ${label}` : from ? `, p. ${from}` : ""}` : "";
    const explanation = [plainText(card.al), source].filter(Boolean).join("\n\n");
    if (!titles.has(card.ch)) throw new Error(`${card.id}: chapter ${card.ch} has no title.`);
    return {
      subjectCode: subject.code,
      subjectName: subject.name,
      chapterNumber: String(card.ch),
      chapterTitle: titles.get(card.ch),
      cardKey: card.id,
      topic: card.t ?? "",
      prompt: plainText(card.q),
      answer: plainText(card.a),
      explanation,
      sourcePage: Number.isInteger(from) ? from : null,
      sourceKind: sourceKind(card),
    };
  });
}

export function toCsv(rows) {
  const lines = rows.map((row) =>
    [
      row.subjectCode,
      row.subjectName,
      row.chapterNumber,
      row.chapterTitle,
      row.cardKey,
      row.topic,
      row.prompt,
      row.answer,
      row.explanation,
      row.sourcePage,
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n") + "\n";
}

function readJson(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined;
}

export function buildDeck(dataDir) {
  const rows = [];
  for (const subject of caFinalSubjects) {
    const folder = join(dataDir, subject.dir);
    const data = readJson(join(folder, "cards.json"));
    if (!data) throw new Error(`Missing ${join(folder, "cards.json")}.`);
    rows.push(...subjectRows(subject, data, readJson(join(folder, "book.json")) ?? {}));
  }
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.cardKey)) throw new Error(`Card ID ${row.cardKey} appears twice.`);
    seen.add(row.cardKey);
  }
  return rows;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [dataDir, outputDir] = process.argv.slice(2);
  if (!dataDir || !outputDir) {
    console.error("Usage: node scripts/ca-final-deck.mjs <data-dir> <output-dir>");
    process.exit(1);
  }
  const rows = buildDeck(dataDir);
  mkdirSync(outputDir, { recursive: true });
  // One file per paper keeps each upload under the hosting request limit (about 4.5 MB).
  for (const subject of caFinalSubjects) {
    const subjectRows = rows.filter((row) => row.subjectCode === subject.code);
    const file = join(outputDir, `ca-final-${subject.code.toLowerCase()}.csv`);
    // The BOM tells the spreadsheet parser the file is UTF-8, so dashes and rupee signs survive.
    writeFileSync(file, "\uFEFF" + toCsv(subjectRows));
    console.log(`${subject.code}: ${subjectRows.length} cards -> ${file}`);
  }
}
