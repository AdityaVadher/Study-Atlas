import type { NotesAnalysis, SummaryAnalysis } from "@/lib/types";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBullet(bullet: string) {
  const cleaned = bullet.replace(/^source snippet:\s*/i, "");
  const match = cleaned.match(/^([^:]{3,52}):\s+(.+)$/);

  if (!match) {
    return escapeHtml(cleaned);
  }

  return `<strong>${escapeHtml(match[1])}:</strong> ${escapeHtml(match[2])}`;
}

export function buildNotebookHtml(input: {
  title: string;
  summary: SummaryAnalysis | null;
  notes: NotesAnalysis | null;
}) {
  const summaryItems =
    input.summary?.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("") ?? "";
  const sections =
    input.notes?.sections
      .map(
        (section) => `
          <h2>${escapeHtml(section.title)}</h2>
          <ul>
            ${section.bullets.map((bullet) => `<li>${renderBullet(bullet)}</li>`).join("")}
          </ul>
        `,
      )
      .join("") ?? "";

  return `
    <h1>${escapeHtml(input.title)}</h1>
    ${
      summaryItems
        ? `
          <h2>Executive Summary</h2>
          <ul>${summaryItems}</ul>
        `
        : ""
    }
    ${sections}
  `;
}
