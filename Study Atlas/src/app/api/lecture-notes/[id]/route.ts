import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { getLectureNoteById } from "@/lib/db";
import { removeLectureNote } from "@/lib/materials";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireCurrentAccountUser();
    const { id } = await params;
    const note = getLectureNoteById(id, user.id);

    if (!note?.localPath) {
      return NextResponse.json({ error: "No uploaded file is attached to this lecture note." }, { status: 404 });
    }

    if (note.localPath.startsWith("gdrive://") || note.localPath.startsWith("s3://")) {
      return NextResponse.json(
        { error: "This file is stored externally. Open it from its Drive link." },
        { status: 400 },
      );
    }

    const bytes = await readFile(note.localPath);
    const filename = (note.fileName || note.title).replace(/["\r\n]/g, "_");
    const headers = new Headers({
      "Content-Type": note.mimeType || "application/octet-stream",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, max-age=60",
    });

    return new Response(bytes, { headers });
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
