import { NextResponse } from "next/server";
import { z } from "zod";

import { saveNotebookHtml } from "@/lib/materials";

export const runtime = "nodejs";

const saveNotebookSchema = z.object({
  html: z.string().min(1),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ materialId: string }> },
) {
  try {
    const { materialId } = await params;
    const body = saveNotebookSchema.parse(await request.json());
    saveNotebookHtml({ materialId, html: body.html });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Notebook could not be saved." },
      { status: 400 },
    );
  }
}
