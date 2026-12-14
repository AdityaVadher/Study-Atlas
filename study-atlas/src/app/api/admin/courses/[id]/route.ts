import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/admin";
import { setCoursePublished } from "@/lib/official-decks";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdminUser();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Not allowed." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as { isPublished?: boolean };

    if (typeof body.isPublished !== "boolean") {
      return NextResponse.json({ error: "Say whether the course is published." }, { status: 400 });
    }

    await setCoursePublished(id, body.isPublished);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The course could not be updated." },
      { status: 400 },
    );
  }
}
