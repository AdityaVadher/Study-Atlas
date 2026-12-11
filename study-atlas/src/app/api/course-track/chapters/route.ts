import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { createCourseChapter, removeCourseChapters } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as { subjectId?: string; title?: string };
    const chapter = await createCourseChapter(user.id, {
      subjectId: body.subjectId ?? "",
      title: body.title ?? "",
    });

    return NextResponse.json({ chapter });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Chapter could not be created." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as { ids?: unknown };
    const ids = Array.isArray(body.ids)
      ? body.ids.map((id) => String(id))
      : [];
    const count = await removeCourseChapters(user.id, ids);

    return NextResponse.json({ ok: true, count });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Chapters could not be deleted." },
      { status: 400 },
    );
  }
}
