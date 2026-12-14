import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/admin";
import { importOfficialDeck, parseDeckFile } from "@/lib/official-decks";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    await requireAdminUser();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Not allowed." }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const courseId = String(formData.get("courseId") ?? "");
    const dryRun = formData.get("dryRun") === "true";
    const file = formData.get("file");

    if (!courseId) {
      return NextResponse.json({ error: "Choose a course." }, { status: 400 });
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Upload an Excel or CSV file." }, { status: 400 });
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Files must be 10 MB or smaller. Split the deck by subject." }, { status: 400 });
    }

    const parsed = parseDeckFile(Buffer.from(await file.arrayBuffer()));

    if (parsed.errors.length > 0) {
      return NextResponse.json(
        { error: `Fix these rows and upload again. Nothing was imported.`, rowErrors: parsed.errors.slice(0, 50), totalErrors: parsed.errors.length },
        { status: 400 },
      );
    }

    if (dryRun) {
      return NextResponse.json({ ok: true, dryRun: true, rows: parsed.rows.length, derivedKeys: parsed.derivedKeys });
    }

    const result = await importOfficialDeck(courseId, parsed.rows);
    return NextResponse.json({ ok: true, rows: parsed.rows.length, derivedKeys: parsed.derivedKeys, result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The deck could not be imported." },
      { status: 400 },
    );
  }
}
