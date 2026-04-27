import { NextResponse } from "next/server";

import { saveStudyDay } from "@/lib/materials";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const studyDay = saveStudyDay(body);

    return NextResponse.json({ studyDay });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The study day could not be saved." },
      { status: 400 },
    );
  }
}
