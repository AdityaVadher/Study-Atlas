import { NextResponse } from "next/server";

import { seedSampleMonthData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Sample data seeding is disabled in production." },
      { status: 403 },
    );
  }

  const result = seedSampleMonthData();
  return NextResponse.json(result);
}
