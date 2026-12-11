import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { removeCourseSubject } from "@/lib/materials";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await context.params;
    await removeCourseSubject(user.id, id);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Subject could not be deleted." },
      { status: 400 },
    );
  }
}
