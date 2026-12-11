import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { clearFlashcardLibrary, createManualFlashcard } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as {
      topic?: string;
      prompt?: string;
      answer?: string;
      sourceExcerpt?: string;
      materialId?: string;
      rank?: "N" | "S" | "A" | "B" | "C";
    };

    await createManualFlashcard(user.id, {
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
      {
        error:
          error instanceof Error
            ? error.message
            : "The flashcard could not be created.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE() {
  try {
    const user = await requireCurrentAccountUser();
    await clearFlashcardLibrary(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The flashcard library could not be cleared.",
      },
      { status: 400 },
    );
  }
}
