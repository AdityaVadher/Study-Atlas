import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { requestAccountDeletion } from "@/lib/account-deletion";
import { requireCurrentAccountUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const body = (await request.json()) as unknown;
    const deletionRequest = await requestAccountDeletion(user.id, user.email, body);

    return NextResponse.json({ deletionRequest });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Deletion request could not be logged." },
      { status: 400 },
    );
  }
}
