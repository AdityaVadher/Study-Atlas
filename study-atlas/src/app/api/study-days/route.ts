import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { saveStudyDay } from "@/lib/materials";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as unknown;
    const studyDay = await saveStudyDay(user.id, body);

    return NextResponse.json({ studyDay });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The study day could not be saved." },
      { status: 400 },
    );
  }
}
