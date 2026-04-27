import { NextResponse } from "next/server";

import { createCourseSubject } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { name?: string };
    const subject = createCourseSubject({ name: body.name ?? "" });

    return NextResponse.json({ subject });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Subject could not be created." },
      { status: 400 },
    );
  }
}
