import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { getGoogleDriveAuthUrl } from "@/lib/google-drive-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireCurrentAccountUser();
    return NextResponse.redirect(getGoogleDriveAuthUrl(user.id));
  } catch (error) {
    return new Response(
      error instanceof Error ? error.message : "Google Drive setup could not start.",
      {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      },
    );
  }
}
