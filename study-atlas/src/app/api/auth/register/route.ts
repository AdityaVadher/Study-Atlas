import { NextResponse } from "next/server";

import { requestRegistrationOtp } from "@/lib/auth";
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email : "unknown";
    const limit = await checkRateLimit({
      key: rateLimitKey(request, "register", email),
      limit: 4,
      windowMs: 15 * 60 * 1000,
    });

    if (!limit.ok) {
      return NextResponse.json(
        { error: `Too many signup attempts. Try again in ${limit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }

    const verification = await requestRegistrationOtp(body);
    return NextResponse.json({ verification });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Verification email could not be sent." },
      { status: 400 },
    );
  }
}
