import htmlToDocx from "html-to-docx";
import { z } from "zod";

import { requireCurrentAccountUser } from "@/lib/auth";
import { storeObject } from "@/lib/storage";

export const runtime = "nodejs";

const exportNotebookSchema = z.object({
  title: z.string().trim().min(1),
  html: z.string().min(1),
});

function safeFileName(title: string) {
  return title.replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = exportNotebookSchema.parse(await request.json());
    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Aptos, Calibri, Arial, sans-serif; color: #111827; }
            h1 { font-size: 30pt; margin-bottom: 20pt; }
            h2 { font-size: 20pt; margin-top: 22pt; margin-bottom: 10pt; }
            h3 { font-size: 15pt; margin-top: 16pt; }
            p, li { font-size: 12pt; line-height: 1.5; }
            li { margin-bottom: 7pt; }
          </style>
        </head>
        <body>${body.html}</body>
      </html>
    `;
    const documentBuffer = await htmlToDocx(html, undefined, {
      table: { row: { cantSplit: true } },
      footer: false,
      pageNumber: false,
    });
    const fileName = `${safeFileName(body.title)}_notebook.docx`;
    const stored = await storeObject({
      userId: user.id,
      area: "exports",
      fileName,
      bytes: Buffer.from(documentBuffer),
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    return new Response(new Uint8Array(documentBuffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Study-Atlas-Storage": stored.storage,
        "X-Study-Atlas-Storage-Reference": stored.reference,
      },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Notebook could not be exported." },
      { status: 400 },
    );
  }
}
