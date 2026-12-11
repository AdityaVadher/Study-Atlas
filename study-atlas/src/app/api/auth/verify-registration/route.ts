import { NextResponse } from "next/server";

import { verifyRegistrationOtp } from "@/lib/auth";
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email : "unknown";
    const limit = await checkRateLimit({
      key: rateLimitKey(request, "verify-registration", email),
      limit: 8,
      windowMs: 15 * 60 * 1000,
    });

    if (!limit.ok) {
      return NextResponse.json(
        { error: `Too many verification attempts. Try again in ${limit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }

    const user = await verifyRegistrationOtp(body);
    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Account could not be verified." },
      { status: 400 },
    );
  }
}
