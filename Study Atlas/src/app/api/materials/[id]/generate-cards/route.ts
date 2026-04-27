import { NextResponse } from "next/server";

import { regenerateFlashcardsForMaterial } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const count = await regenerateFlashcardsForMaterial(id);
    return NextResponse.json({ ok: true, count });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI flashcards could not be generated." },
      { status: 400 },
    );
  }
}
