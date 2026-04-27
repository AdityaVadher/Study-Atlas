import "server-only";

import { z } from "zod";

import type {
  FlashcardDraft,
  MaterialCategory,
  NotesAnalysis,
  PaperTopicSeed,
  SummaryAnalysis,
} from "@/lib/types";
import { getGeminiClient, getGeminiModel } from "@/lib/gemini";

const studyPackSchema = {
  type: "object",
  properties: {
    summary: {
      type: "array",
      description: "A concise summary of the material in 3 to 6 standalone bullets.",
      minItems: 3,
      maxItems: 6,
      items: { type: "string" },
    },
    notes: {
      type: "array",
      description:
        "Detailed exam-ready notebook sections with a short heading and 4 to 7 useful bullets.",
      minItems: 4,
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          bullets: {
            type: "array",
            minItems: 4,
            maxItems: 7,
            items: { type: "string" },
          },
        },
        required: ["title", "bullets"],
      },
    },
    flashcards: {
      type: "array",
      description:
        "Active-recall flashcards grounded in the source with topic, prompt, answer, and source excerpt.",
      minItems: 6,
      maxItems: 12,
      items: {
        type: "object",
        properties: {
          topic: { type: "string" },
          prompt: { type: "string" },
          answer: { type: "string" },
          sourceExcerpt: { type: "string" },
        },
        required: ["topic", "prompt", "answer", "sourceExcerpt"],
      },
    },
    paperTopics: {
      type: "array",
      description:
        "Recurring exam-relevant topics only when the material is a past paper or question bank. Use an empty array for textbooks.",
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          topic: { type: "string" },
          frequency: {
            type: "integer",
            minimum: 1,
            maximum: 10,
          },
          sampleQuestions: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: { type: "string" },
          },
        },
        required: ["topic", "frequency", "sampleQuestions"],
      },
    },
  },
  required: ["summary", "notes", "flashcards", "paperTopics"],
} as const;

const parsedStudyPackSchema = z.object({
  summary: z.array(z.string()).min(3).max(6),
  notes: z
    .array(
      z.object({
        title: z.string(),
        bullets: z.array(z.string()).min(4).max(7),
      }),
    )
    .min(4)
    .max(8),
  flashcards: z
    .array(
      z.object({
        topic: z.string(),
        prompt: z.string(),
        answer: z.string(),
        sourceExcerpt: z.string(),
      }),
    )
    .min(6)
    .max(12),
  paperTopics: z
    .array(
      z.object({
        topic: z.string(),
        frequency: z.number().int().min(1).max(10),
        sampleQuestions: z.array(z.string()).min(1).max(3),
      }),
    )
    .max(8),
});

function compactWhitespace(text: string) {
  return text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function clipText(text: string, maxChars = 24000) {
  const normalized = compactWhitespace(text);

  if (normalized.length <= maxChars) {
    return normalized;
  }

  const head = normalized.slice(0, Math.floor(maxChars * 0.45));
  const middleStart = Math.max(
    Math.floor(normalized.length / 2) - Math.floor(maxChars * 0.15),
    0,
  );
  const middle = normalized.slice(middleStart, middleStart + Math.floor(maxChars * 0.3));
  const tail = normalized.slice(-Math.floor(maxChars * 0.25));

  return [
    head.trim(),
    "[... middle excerpt omitted for length ...]",
    middle.trim(),
    "[... ending excerpt ...]",
    tail.trim(),
  ].join("\n\n");
}

function buildInstructions(category: MaterialCategory, title: string, subject: string | null) {
  const categoryLabel =
    category === "textbook"
      ? "textbook"
      : category === "past-paper"
        ? "past paper"
        : "question bank";
  const categoryGuidance =
    category === "textbook"
      ? [
          "Focus on high-yield concepts, definitions, stages, mechanisms, factors, uses, significance, and cause-effect relationships.",
          "Prefer note titles that sound like exam revision headings, not generic labels.",
          "For audit, law, tax, or CA-style material, preserve technical terms and the logical structure of the standard/provision.",
          "Flashcards should cover definitions, process steps, comparisons, factors, outcomes, and why the topic matters.",
        ].join(" ")
      : [
          "Focus on repeated examinable themes, common question angles, and topics students are likely to be asked again.",
          "paperTopics should be concept names, not instruction words like explain, discuss, define, or short note.",
          "Use sampleQuestions that sound like realistic exam prompts.",
        ].join(" ");

  return [
    "You are helping generate study material for one student.",
    `The material is a ${categoryLabel} titled "${title}".`,
    subject ? `Subject: ${subject}.` : "Subject may be inferred from the content.",
    "Return concise, accurate study artifacts in strict JSON.",
    "Use only information grounded in the provided material.",
    categoryGuidance,
    "Write flashcards for active recall, not trivia.",
    "Every flashcard prompt must be a clean exam-style question, not a sentence fragment.",
    "Flashcard answers must be descriptive and exam-ready, especially for CA Final style revision.",
    "Do not write one-line answers unless the source itself only supports a one-line fact.",
    "Each answer should explain the concept using only the textbook text, with enough detail that the student can revise from the card alone.",
    "Use compact paragraphs or semicolon-separated clauses when useful, but never add outside knowledge.",
    "Keep topics short and specific, usually two to five words.",
    "Make the summary feel like a last-minute revision sheet, not a generic paraphrase.",
    "Make the notes much more structured and exam-ready than the summary.",
    "Notes should read like a clean markdown study document: strong section headings, concise but descriptive bullets, and no fluffy paraphrasing.",
    "Each note section should include the rule/principle, explanation, conditions or responsibilities, and exam angle where supported by the source.",
    "When a source line is especially important, include it as a bullet starting with Source snippet:",
    "Avoid tiny one-line notes. Bullets should be useful enough to revise from directly.",
    "For paperTopics, extract only exam-relevant recurring concepts if the material looks like a past paper or question bank. Otherwise return an empty array.",
    "Each sourceExcerpt should be copied or lightly cleaned from the source material so the student can trace it back.",
    "Avoid duplicate bullets, duplicate flashcards, vague topics, and filler language.",
  ].join(" ");
}

export async function generateStudyPackWithLLM(input: {
  title: string;
  subject: string | null;
  category: MaterialCategory;
  content: string;
}) {
  const client = getGeminiClient();
  const response = await client.models.generateContent({
    model: getGeminiModel(),
    contents: `Material content:\n\n${clipText(input.content)}`,
    config: {
      systemInstruction: buildInstructions(input.category, input.title, input.subject),
      responseMimeType: "application/json",
      responseJsonSchema: studyPackSchema,
    },
  });

  const text = response.text;

  if (!text) {
    throw new Error("Gemini did not return structured study data.");
  }

  const parsed = parsedStudyPackSchema.parse(JSON.parse(text));

  const summary: SummaryAnalysis = {
    bullets: parsed.summary.map((bullet) => bullet.trim()),
  };

  const notes: NotesAnalysis = {
    sections: parsed.notes.map((section) => ({
      title: section.title.trim(),
      bullets: section.bullets.map((bullet) => bullet.trim()),
    })),
  };

  const flashcards: FlashcardDraft[] = parsed.flashcards.map((card) => ({
    topic: card.topic.trim(),
    prompt: card.prompt.trim(),
    answer: card.answer.trim(),
    sourceExcerpt: card.sourceExcerpt.trim(),
  }));

  const paperTopics: PaperTopicSeed[] = parsed.paperTopics.map((topic) => ({
    topic: topic.topic.trim(),
    frequency: topic.frequency,
    sampleQuestions: topic.sampleQuestions.map((question) => question.trim()),
  }));

  return {
    summary,
    notes,
    flashcards,
    paperTopics,
  };
}
