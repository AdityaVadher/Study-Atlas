import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

import { requireCurrentAccountUser } from "@/lib/auth";
import { importFlashcards } from "@/lib/materials";
import type { CardRank, FlashcardDraft } from "@/lib/types";

export const runtime = "nodejs";

function value(row: Record<string, unknown>, names: string[]) {
  const key = Object.keys(row).find((candidate) =>
    names.some((name) => candidate.trim().toLowerCase() === name),
  );

  return key ? String(row[key] ?? "").trim() : "";
}

function rankValue(raw: string): CardRank | undefined {
  const rank = raw.trim().toUpperCase();
  return rank === "N" || rank === "S" || rank === "A" || rank === "B" || rank === "C"
    ? rank
    : undefined;
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const formData = await request.formData();
    const materialId = String(formData.get("materialId") ?? "");
    const fileValue = formData.get("file");

    if (!(fileValue instanceof File) || fileValue.size === 0) {
      return NextResponse.json({ error: "Upload an Excel or CSV file." }, { status: 400 });
    }

    const buffer = Buffer.from(await fileValue.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const firstSheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

    const cards: Array<FlashcardDraft & { materialId?: string }> = rows
      .map((row) => ({
        materialId: materialId || undefined,
        topic: value(row, ["topic", "chapter", "subject"]),
        prompt: value(row, ["question", "prompt", "front"]),
        answer: value(row, ["answer", "back", "solution"]),
        sourceExcerpt: value(row, ["source", "sourceexcerpt", "reference", "excerpt"]),
        rank: rankValue(value(row, ["rank", "category", "importance", "priority"])),
      }))
      .filter((card) => card.topic && card.prompt && card.answer)
      .map((card) => ({
        ...card,
        sourceExcerpt: card.sourceExcerpt || "Imported from spreadsheet.",
      }));

    if (cards.length === 0) {
      return NextResponse.json(
        {
          error:
            "No flashcards found. Use columns named topic, question, answer, and optional source.",
        },
        { status: 400 },
      );
    }

    const count = await importFlashcards(user.id, cards);
    return NextResponse.json({ ok: true, count });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The spreadsheet could not be imported." },
      { status: 400 },
    );
  }
}
