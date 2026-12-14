import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { reviewCard } from "@/lib/materials";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as {
      cardId?: string;
      rating?: number;
      durationMs?: number;
    };

    const card = await reviewCard(user.id, {
      cardId: body.cardId ?? "",
      rating: Number(body.rating),
      durationMs: typeof body.durationMs === "number" ? Math.max(0, Math.round(body.durationMs)) : undefined,
    });

    return NextResponse.json({ card });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The review result could not be saved.",
      },
      { status: 400 },
    );
  }
}
