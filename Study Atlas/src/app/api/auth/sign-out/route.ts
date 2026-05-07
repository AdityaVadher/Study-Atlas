import { NextResponse } from "next/server";

import { signOutAccount } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  await signOutAccount();
  return NextResponse.json({ ok: true });
}
