import { NextResponse } from "next/server";

import { removeMaterial } from "@/lib/materials";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    removeMaterial(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The textbook could not be deleted." },
      { status: 400 },
    );
  }
}
