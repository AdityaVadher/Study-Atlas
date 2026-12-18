import { NextResponse } from "next/server";
import { z } from "zod";

import { requireCurrentAccountUser } from "@/lib/auth";
import { listMcqCards, reviewMcqCard } from "@/lib/mcq-cards";

export const runtime = "nodejs";

const scopeSchema = z.object({ subjectCode: z.string().max(20).optional(), chapterId: z.string().uuid().optional() });
const reviewSchema = z.object({ questionId: z.string().uuid(), rating: z.number().int().min(1).max(4) });

function failure(error: unknown, fallback: string) {
  return NextResponse.json({ error: error instanceof Error ? error.message : fallback }, { status: 400 });
}

export async function GET(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const params = new URL(request.url).searchParams;
    const scope = scopeSchema.parse({
      subjectCode: params.get("subject") ?? undefined,
      chapterId: params.get("chapter") ?? undefined,
    });
    return NextResponse.json(await listMcqCards(user.id, scope));
  } catch (error) {
    return failure(error, "The MCQs could not be loaded.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    await reviewMcqCard(user.id, reviewSchema.parse(await request.json()));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error, "The review result could not be saved.");
  }
}
