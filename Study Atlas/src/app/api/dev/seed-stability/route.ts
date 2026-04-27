import { NextResponse } from "next/server";

import { seedSampleStabilityData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Sample stability seeding is disabled in production." },
      { status: 403 },
    );
  }

  const result = seedSampleStabilityData();
  return NextResponse.json(result);
}
