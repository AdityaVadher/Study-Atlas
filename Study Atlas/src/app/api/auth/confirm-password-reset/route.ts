import { NextResponse } from "next/server";

import { confirmPasswordReset } from "@/lib/auth";
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email : "unknown";
    const limit = await checkRateLimit({
      key: rateLimitKey(request, "password-reset-confirm", email),
      limit: 6,
      windowMs: 15 * 60 * 1000,
    });

    if (!limit.ok) {
      return NextResponse.json(
        { error: `Too many reset attempts. Try again in ${limit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }

    const result = await confirmPasswordReset(body);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Password could not be reset." },
      { status: 400 },
    );
  }
}
