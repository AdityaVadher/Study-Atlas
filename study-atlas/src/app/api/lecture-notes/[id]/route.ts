import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { removeLectureNote } from "@/lib/materials";
import { getSupabaseLectureNoteById } from "@/lib/supabase-lecture-notes";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    const note = await getSupabaseLectureNoteById(id, user.id);

    if (!note?.localPath) {
      return NextResponse.json({ error: "No uploaded file is attached to this lecture note." }, { status: 404 });
    }

    if (note.localPath.startsWith("gdrive://")) {
      const fileId = note.localPath.slice("gdrive://".length);
      return NextResponse.redirect(`https://drive.google.com/file/d/${fileId}/preview`);
    }

    if (note.driveUrl) {
      return NextResponse.redirect(note.driveUrl);
    }

    return NextResponse.json(
      { error: "This file is stored externally but does not have an openable Drive link." },
      { status: 400 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The lecture note file could not be opened." },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    await removeLectureNote(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The lecture note could not be deleted." },
      { status: 400 },
    );
  }
}
