import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    { error: "Stability seeding now runs through the Supabase load-test script." },
    { status: 410 },
  );
}
