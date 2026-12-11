import { NextResponse } from "next/server";

import { getCurrentAccountUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ user: await getCurrentAccountUser({ refreshCookies: true }) });
}
