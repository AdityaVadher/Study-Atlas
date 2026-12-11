import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { createLectureNote } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const formData = await request.formData();
    const fileValue = formData.get("file");
    const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;

    await createLectureNote({
      userId: user.id,
      title: String(formData.get("title") ?? ""),
      folderId: String(formData.get("folderId") ?? ""),
      folderName: String(formData.get("folderName") ?? ""),
      materialId: String(formData.get("materialId") ?? ""),
      driveUrl: String(formData.get("driveUrl") ?? ""),
      noteText: String(formData.get("noteText") ?? ""),
      file,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The lecture note could not be saved." },
      { status: 400 },
    );
  }
}
