import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  source: "memory" | "supabase";
};

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();
const cleanupEvery = 250;
let checks = 0;

function cleanup(now: number) {
  checks += 1;

  if (checks % cleanupEvery !== 0) {
    return;
  }

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

function checkMemoryRateLimit(input: { key: string; limit: number; windowMs: number }): RateLimitResult {
  const now = Date.now();
  cleanup(now);

  const existing = buckets.get(input.key);
  const bucket = existing && existing.resetAt > now ? existing : { count: 0, resetAt: now + input.windowMs };

  bucket.count += 1;
  buckets.set(input.key, bucket);

  const remaining = Math.max(input.limit - bucket.count, 0);
  const retryAfterSeconds = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);

  return {
    ok: bucket.count <= input.limit,
    remaining,
    resetAt: bucket.resetAt,
    retryAfterSeconds,
    source: "memory",
  };
}

export async function checkRateLimit(input: { key: string; limit: number; windowMs: number }): Promise<RateLimitResult> {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    return checkMemoryRateLimit(input);
  }

  const { data, error } = await supabase
    .rpc("check_rate_limit", {
      p_key: input.key,
      p_limit: input.limit,
      p_window_seconds: Math.ceil(input.windowMs / 1000),
    })
    .single<{
      ok: boolean;
      remaining: number;
      reset_at: string;
      retry_after_seconds: number;
    }>();

  if (error || !data) {
    console.warn("[Study Atlas] Supabase rate limit fallback:", error?.message ?? "No rate-limit response.");
    return checkMemoryRateLimit(input);
  }

  return {
    ok: data.ok,
    remaining: data.remaining,
    resetAt: new Date(data.reset_at).getTime(),
    retryAfterSeconds: data.retry_after_seconds,
    source: "supabase",
  };
}

export function rateLimitKey(request: Request, scope: string, identifier: string) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "unknown";

  return `${scope}:${identifier.toLowerCase()}:${ip}`;
}
