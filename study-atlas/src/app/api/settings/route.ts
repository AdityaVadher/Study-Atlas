import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { getCachedSettingsDataForUser, saveAppSettings } from "@/lib/materials";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireCurrentAccountUser();
  return NextResponse.json({ settings: await getCachedSettingsDataForUser(user.id) });
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const owner = request.headers.get("X-Study-Owner");
    if (owner && owner !== user.id) return NextResponse.json({ error: "Account changed. Reload before saving." }, { status: 409 });
    const body = (await request.json()) as unknown;
    const settings = await saveAppSettings(user.id, body);

    return NextResponse.json({ settings });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Settings could not be saved." },
      { status: 400 },
    );
  }
}
