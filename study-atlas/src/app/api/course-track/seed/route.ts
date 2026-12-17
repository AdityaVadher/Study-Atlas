import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { seedCourseTrackFromCatalog } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await requireCurrentAccountUser();
    const result = await seedCourseTrackFromCatalog(user.id);

    if (!result.catalogAvailable) {
      return NextResponse.json({ error: "The CA Final syllabus is not published yet." }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The syllabus could not be added." },
      { status: 400 },
    );
  }
}
