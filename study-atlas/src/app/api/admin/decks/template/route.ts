import { NextResponse } from "next/server";

import { getCurrentAdminUser } from "@/lib/admin";
import { deckTemplateCsv } from "@/lib/official-decks";

export const runtime = "nodejs";

export async function GET() {
  if (!(await getCurrentAdminUser())) {
    return NextResponse.json({ error: "Only Study Atlas admins can do this." }, { status: 403 });
  }

  return new NextResponse(`${deckTemplateCsv}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="study-atlas-deck-template.csv"',
    },
  });
}
