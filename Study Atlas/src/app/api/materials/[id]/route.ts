import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { removeMaterial } from "@/lib/materials";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    await removeMaterial(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The textbook could not be deleted." },
      { status: 400 },
    );
  }
}
