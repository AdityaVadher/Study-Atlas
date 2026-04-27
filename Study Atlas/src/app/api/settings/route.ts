import { NextResponse } from "next/server";

import { getSettingsData, saveAppSettings } from "@/lib/materials";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ settings: getSettingsData() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const settings = saveAppSettings(body);

    return NextResponse.json({ settings });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Settings could not be saved." },
      { status: 400 },
    );
  }
}
