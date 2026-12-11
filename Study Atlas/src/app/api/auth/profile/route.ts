import { NextResponse } from "next/server";

import { requireCurrentAccountUser, updateAccountProfile } from "@/lib/auth";
import { invalidateUserDataCache } from "@/lib/materials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const payload = (await request.json()) as unknown;
    const updated = await updateAccountProfile(user.id, payload);
    invalidateUserDataCache(user.id);

    return NextResponse.json({ user: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Profile could not be updated." },
      { status: 400 },
    );
  }
}
