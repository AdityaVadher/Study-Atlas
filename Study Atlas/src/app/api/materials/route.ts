import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { createMaterial } from "@/lib/materials";
import {
  materialCategories,
  type MaterialCategory,
} from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const formData = await request.formData();
    const title = String(formData.get("title") ?? "");
    const subject = String(formData.get("subject") ?? "");
    const category = String(formData.get("category") ?? "");
    const folderId = String(formData.get("folderId") ?? "");
    const folderName = String(formData.get("folderName") ?? "");
    const pastedText = String(formData.get("pastedText") ?? "");
    const fileValue = formData.get("file");
    const file =
      fileValue instanceof File && fileValue.size > 0 ? fileValue : null;

    if (!materialCategories.includes(category as (typeof materialCategories)[number])) {
      return NextResponse.json(
        { error: "Choose whether this is a textbook, past paper, or question bank." },
        { status: 400 },
      );
    }

    const material = await createMaterial({
      userId: user.id,
      title,
      subject,
      category: category as MaterialCategory,
      file,
      pastedText,
      folderId,
      folderName,
    });

    return NextResponse.json({ material });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The upload could not be processed.",
      },
      { status: 400 },
    );
  }
}
