import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { regenerateNotesForMaterial } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    const count = await regenerateNotesForMaterial(user.id, id);
    return NextResponse.json({ ok: true, count });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI notes could not be generated." },
      { status: 400 },
    );
  }
}
