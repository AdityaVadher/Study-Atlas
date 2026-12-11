import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { createCourseSubject } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as { name?: string };
    const subject = await createCourseSubject(user.id, { name: body.name ?? "" });

    return NextResponse.json({ subject });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Subject could not be created." },
      { status: 400 },
    );
  }
}
