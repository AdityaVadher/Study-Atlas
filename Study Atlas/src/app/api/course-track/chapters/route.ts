import { NextResponse } from "next/server";

import { createCourseChapter } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { subjectId?: string; title?: string };
    const chapter = createCourseChapter({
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
