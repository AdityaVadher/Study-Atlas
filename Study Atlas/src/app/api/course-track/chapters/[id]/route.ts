import { NextResponse } from "next/server";

import { saveCourseChapterProgress } from "@/lib/materials";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      difficulty?: "easy" | "medium" | "difficult";
      lectureDone?: boolean;
      revision1Done?: boolean;
      revision2Done?: boolean;
      revision3Done?: boolean;
    };

    saveCourseChapterProgress({
      id,
      difficulty: body.difficulty,
      lectureDone: Boolean(body.lectureDone),
      revision1Done: Boolean(body.revision1Done),
      revision2Done: Boolean(body.revision2Done),
      revision3Done: Boolean(body.revision3Done),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Progress could not be saved." },
      { status: 400 },
    );
  }
}
