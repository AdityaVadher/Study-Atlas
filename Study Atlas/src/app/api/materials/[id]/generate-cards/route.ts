import { NextResponse } from "next/server";
import { z } from "zod";

import { requireCurrentAccountUser } from "@/lib/auth";
import { regenerateFlashcardsForMaterial } from "@/lib/materials";

export const runtime = "nodejs";

const generationSchema = z.object({
  provider: z.enum(["gemini", "openrouter", "groq"]).nullable().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as unknown;
    const parsed = generationSchema.parse(body);
    const count = await regenerateFlashcardsForMaterial(user.id, id, parsed.provider);
    return NextResponse.json({ ok: true, count });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI flashcards could not be generated." },
      { status: 400 },
    );
  }
}
