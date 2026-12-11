import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  if (process.env.NODE_ENV === "production" && process.env.STUDY_ATLAS_ENABLE_SENTRY_TEST !== "true") {
    return NextResponse.json({ error: "Sentry test endpoint is disabled in production." }, { status: 403 });
  }

  try {
    throw new Error("Study Atlas Sentry test error");
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ captured: true });
  }
}
