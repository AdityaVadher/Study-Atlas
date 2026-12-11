import "server-only";

import type {
  FlashcardDraft,
  HighlightLink,
  MaterialDetail,
  NoteSection,
  PaperInsightsAnalysis,
  PaperTopicSeed,
  TopicInsight,
} from "@/lib/types";

const stopwords = new Set([
  "a",
  "about",
  "after",
  "all",
  "also",
  "an",
  "and",
  "any",
  "are",
  "as",
  "at",
  "be",
  "because",
  "been",
  "before",
  "being",
  "between",
  "both",
  "briefly",
  "by",
  "can",
  "compare",
  "define",
  "describe",
  "did",
  "discuss",
  "do",
  "does",
  "during",
  "each",
  "explain",
  "following",
  "for",
  "from",
  "further",
  "give",
  "had",
  "has",
  "have",
  "how",
  "if",
  "important",
  "in",
  "into",
  "is",
  "it",
  "its",
  "justify",
  "list",
  "main",
  "make",
  "marks",
  "mention",
  "more",
  "most",
  "name",
  "note",
  "notes",
  "of",
  "on",
  "or",
  "outline",
  "paper",
  "points",
  "question",
  "questions",
  "short",
  "show",
  "state",
  "such",
  "than",
  "that",
  "the",
  "their",
  "them",
  "these",
  "they",
  "this",
  "those",
  "through",
  "to",
  "under",
  "using",
  "was",
  "what",
  "when",
  "where",
  "which",
  "why",
  "with",
  "write",
]);

function normalizeWhitespace(text: string) {
  return text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim();
}

function clip(text: string, max = 220) {
  if (text.length <= max) {
    return text;
  }

  return `${text.slice(0, max).trimEnd()}...`;
}

function toTokens(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !stopwords.has(token));
}

function splitIntoSentences(text: string) {
  return normalizeWhitespace(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 30);
}

function splitIntoParagraphs(text: string) {
  const paragraphs = normalizeWhitespace(text)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 40);

  if (paragraphs.length > 0) {
    return paragraphs;
  }

  return splitIntoSentences(text);
}

function scoreSentences(sentences: string[]) {
  const frequencies = new Map<string, number>();

  sentences.forEach((sentence) => {
    toTokens(sentence).forEach((token) => {
      frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    });
  });

  return sentences.map((sentence, index) => {
    const tokens = toTokens(sentence);
    const density =
      tokens.reduce((sum, token) => sum + (frequencies.get(token) ?? 0), 0) /
      Math.max(tokens.length, 1);
    const cueBonus = /(defined|refers to|therefore|because|important|key|must|involves)/i.test(
      sentence,
    )
      ? 1.5
      : 1;

    return {
      sentence,
      index,
      score: density * cueBonus,
    };
  });
}

function getKeywordCandidates(text: string) {
  const tokens = toTokens(text);
  const scores = new Map<string, number>();

  tokens.forEach((token) => {
    scores.set(token, (scores.get(token) ?? 0) + 1);
  });

  for (let index = 0; index < tokens.length - 1; index += 1) {
    const bigram = `${tokens[index]} ${tokens[index + 1]}`;
    scores.set(bigram, (scores.get(bigram) ?? 0) + 1.7);
  }

  for (let index = 0; index < tokens.length - 2; index += 1) {
    const trigram = `${tokens[index]} ${tokens[index + 1]} ${tokens[index + 2]}`;
    scores.set(trigram, (scores.get(trigram) ?? 0) + 2.2);
  }

  return [...scores.entries()]
    .filter(([phrase]) => !/\b(?:question|paper|marks|short note)\b/.test(phrase))
    .sort((left, right) => right[1] - left[1]);
}

function getTopKeywords(text: string, limit = 8) {
  const usedRoots = new Set<string>();

  return getKeywordCandidates(text)
    .filter(([phrase]) => {
      const root = phrase.split(" ").slice(0, 2).join(" ");
      if (usedRoots.has(root)) {
        return false;
      }

      usedRoots.add(root);
      return true;
    })
    .slice(0, limit)
    .map(([phrase]) => phrase);
}

function deriveSectionTitle(paragraph: string) {
  const firstLine = paragraph.split("\n")[0]?.trim() ?? "";

  if (firstLine.length > 6 && firstLine.length < 70 && firstLine.split(" ").length <= 10) {
    return firstLine.replace(/[:.-]+$/, "");
  }

  const keywords = getTopKeywords(paragraph, 3);
  if (keywords.length > 0) {
    return keywords
      .map((keyword) => keyword.replace(/\b\w/g, (match) => match.toUpperCase()))
      .join(" • ");
  }

  return clip(paragraph, 48);
}

function questionLines(text: string) {
  const lines = normalizeWhitespace(text)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 18);

  const questions = lines.filter((line) =>
    /(^\d+[\).]|^q\d+|[?]$|\b(?:define|explain|describe|compare|differentiate|write|short note|discuss|why|how|what|when|derive)\b)/i.test(
      line,
    ),
  );

  return questions.length > 0 ? questions : splitIntoSentences(text).slice(0, 16);
}

function scoreExcerptForTopic(text: string, topicTerms: string[]) {
  const tokens = new Set(toTokens(text));
  const overlap = topicTerms.filter((term) => tokens.has(term)).length;
  const phraseBonus = topicTerms.join(" ");
  const exactMatch = phraseBonus.length > 4 && text.toLowerCase().includes(phraseBonus);
  return overlap / Math.max(topicTerms.length, 1) + (exactMatch ? 0.5 : 0);
}

export function buildHighlightMatches(
  topic: string,
  textbooks: MaterialDetail[],
): HighlightLink[] {
  const topicTerms = topic.split(" ").flatMap((term) => toTokens(term));
  const matches: HighlightLink[] = [];

  textbooks.forEach((textbook) => {
    splitIntoParagraphs(textbook.content).forEach((paragraph) => {
      const score = scoreExcerptForTopic(paragraph, topicTerms);

      if (score < 0.55) {
        return;
      }

      matches.push({
        materialId: textbook.id,
        materialTitle: textbook.title,
        excerpt: clip(paragraph, 280),
        score,
        matchingTerms: topicTerms,
      });
    });
  });

  return matches
    .sort((left, right) => right.score - left.score)
    .slice(0, 4);
}

function titleCase(phrase: string) {
  return phrase.replace(/\b\w/g, (match) => match.toUpperCase());
}

export function buildPaperInsightsFromTopics(
  topics: PaperTopicSeed[],
  textbooks: MaterialDetail[],
): PaperInsightsAnalysis {
  return {
    topics: topics
      .map((topic) => ({
        topic: titleCase(topic.topic),
        frequency: topic.frequency,
        sampleQuestions: topic.sampleQuestions.map((line) => clip(line, 120)),
        highlights: buildHighlightMatches(topic.topic, textbooks),
      }))
      .filter((topic) => topic.sampleQuestions.length > 0 || topic.highlights.length > 0)
      .sort(
        (left, right) =>
          right.frequency - left.frequency || right.highlights.length - left.highlights.length,
      )
      .slice(0, 8),
  };
}

export function wordCount(text: string) {
  return normalizeWhitespace(text).split(/\s+/).filter(Boolean).length;
}

export function createPreview(text: string) {
  return clip(normalizeWhitespace(text).replace(/\n+/g, " "), 180);
}

export function summarizeText(text: string, limit = 5) {
  const sentences = splitIntoSentences(text);
  const scored = scoreSentences(sentences)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .sort((left, right) => left.index - right.index);

  return scored.map(({ sentence }) => clip(sentence, 200));
}

export function buildNotes(text: string, limit = 4) {
  const sections = splitIntoParagraphs(text)
    .map((paragraph) => {
      const bullets = summarizeText(paragraph, 3);
      return {
        title: deriveSectionTitle(paragraph),
        bullets: bullets.length > 0 ? bullets : [clip(paragraph, 180)],
        score: bullets.length + getTopKeywords(paragraph, 2).length,
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);

  return sections.map<NoteSection>(({ title, bullets }) => ({
    title,
    bullets,
  }));
}

export function generateFlashcards(text: string, limit = 12) {
  const sentences = scoreSentences(splitIntoSentences(text))
    .sort((left, right) => right.score - left.score)
    .slice(0, limit * 2);

  const cards: FlashcardDraft[] = [];
  const prompts = new Set<string>();

  sentences.forEach(({ sentence }) => {
    if (cards.length >= limit) {
      return;
    }

    const cleaned = sentence.replace(/\s+/g, " ").trim();
    const topic = titleCase(getTopKeywords(cleaned, 1)[0] ?? "Key Idea");

    const pattern =
      cleaned.match(/^(.{4,80}?)\s+(?:is|are|refers to|means)\s+(.{8,220})$/i) ??
      cleaned.match(/^(.{4,80}?):\s*(.{8,220})$/i);

    const prompt = pattern
      ? `What should you remember about ${pattern[1].replace(/[.:]+$/, "")}?`
      : `Explain ${topic}.`;

    const answer = pattern ? pattern[2] : cleaned;

    if (prompts.has(prompt)) {
      return;
    }

    prompts.add(prompt);
    cards.push({
      topic,
      prompt: clip(prompt, 120),
      answer: clip(answer, 240),
      sourceExcerpt: clip(cleaned, 180),
      rank: "N",
    });
  });

  return cards.slice(0, limit);
}

export function buildPaperInsights(
  paper: MaterialDetail,
  textbooks: MaterialDetail[],
): PaperInsightsAnalysis {
  const lines = questionLines(paper.content);
  const keywords = getTopKeywords(lines.join(" "), 10);
  const topics: TopicInsight[] = [];

  keywords.forEach((keyword) => {
    const relatedQuestions = lines
      .filter((line) =>
        keyword
          .split(" ")
          .every((term) => line.toLowerCase().includes(term.toLowerCase())),
      )
      .slice(0, 3);

    const highlights = buildHighlightMatches(keyword, textbooks);

    if (relatedQuestions.length === 0 && highlights.length === 0) {
      return;
    }

    topics.push({
      topic: titleCase(keyword),
      frequency: Math.max(relatedQuestions.length, 1),
      sampleQuestions: relatedQuestions.map((line) => clip(line, 120)),
      highlights,
    });
  });

  return {
    topics: topics
      .sort(
        (left, right) =>
          right.frequency - left.frequency || right.highlights.length - left.highlights.length,
      )
      .slice(0, 8),
  };
}

export function aggregateTopicInsights(insights: PaperInsightsAnalysis[]) {
  const merged = new Map<string, TopicInsight>();

  insights.forEach((analysis) => {
    analysis.topics.forEach((topic) => {
      const key = topic.topic.toLowerCase();
      const current = merged.get(key);

      if (!current) {
        merged.set(key, {
          topic: topic.topic,
          frequency: topic.frequency,
          sampleQuestions: [...topic.sampleQuestions],
          highlights: [...topic.highlights],
        });
        return;
      }

      current.frequency += topic.frequency;
      current.sampleQuestions = [...new Set([...current.sampleQuestions, ...topic.sampleQuestions])].slice(0, 4);
      current.highlights = [...current.highlights, ...topic.highlights]
        .sort((left, right) => right.score - left.score)
        .filter(
          (highlight, index, collection) =>
            collection.findIndex(
              (candidate) =>
                candidate.materialId === highlight.materialId &&
                candidate.excerpt === highlight.excerpt,
            ) === index,
        )
        .slice(0, 4);
    });
  });

  return [...merged.values()]
    .sort((left, right) => right.frequency - left.frequency || right.highlights.length - left.highlights.length)
    .slice(0, 10);
}
