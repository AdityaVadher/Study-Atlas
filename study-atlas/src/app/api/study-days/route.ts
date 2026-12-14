import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { saveStudyDay } from "@/lib/materials";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const owner = request.headers.get("X-Study-Owner");
    if (owner && owner !== user.id)
      return NextResponse.json(
        { error: "Account changed. Reload before saving." },
        { status: 409 },
      );
    const body = (await request.json()) as unknown;
    const studyDay = await saveStudyDay(user.id, body);

    return NextResponse.json({ studyDay });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The study day could not be saved.",
      },
      {
        status:
          error instanceof Error && error.message.startsWith("Plan changed")
            ? 409
            : 400,
      },
    );
  }
}
