import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/admin";
import { createCourse } from "@/lib/official-decks";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await requireAdminUser();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Not allowed." }, { status: 403 });
  }

  try {
    const body = (await request.json()) as { slug?: string; name?: string };
    await createCourse({ slug: body.slug ?? "", name: body.name ?? "" });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The course could not be created." },
      { status: 400 },
    );
  }
}
