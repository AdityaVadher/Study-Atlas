import { NextResponse } from "next/server";

import { savePomodoroSession } from "@/lib/materials";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const result = savePomodoroSession(body);

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The Pomodoro session could not be saved." },
      { status: 400 },
    );
  }
}
