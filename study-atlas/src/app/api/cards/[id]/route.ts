import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { editFlashcard, moveFlashcardRank, removeFlashcard } from "@/lib/materials";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    const body = (await request.json()) as {
      topic?: string;
      prompt?: string;
      answer?: string;
      sourceExcerpt?: string;
      materialId?: string;
      rank?: "N" | "S" | "A" | "B" | "C";
    };

    if (body.rank && !body.topic && !body.prompt && !body.answer && !body.sourceExcerpt) {
      await moveFlashcardRank(user.id, { id, rank: body.rank });
      return NextResponse.json({ ok: true });
    }

    await editFlashcard(user.id, {
      id,
      topic: body.topic ?? "",
      prompt: body.prompt ?? "",
      answer: body.answer ?? "",
      sourceExcerpt: body.sourceExcerpt ?? "",
      materialId: body.materialId,
      rank: body.rank,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The flashcard could not be updated." },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    await removeFlashcard(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The flashcard could not be deleted." },
      { status: 400 },
    );
  }
}
