import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { removeCourseChapter, saveCourseChapterProgress } from "@/lib/materials";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await context.params;
    const body = (await request.json()) as {
      difficulty?: "easy" | "medium" | "difficult";
      lectureDone?: boolean;
      revision1Done?: boolean;
      revision2Done?: boolean;
      revision3Done?: boolean;
    };

    await saveCourseChapterProgress(user.id, {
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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await context.params;
    await removeCourseChapter(user.id, id);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Chapter could not be deleted." },
      { status: 400 },
    );
  }
}
