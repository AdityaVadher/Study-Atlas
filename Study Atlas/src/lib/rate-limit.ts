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

type RateLimitRow = {
  key: string;
  count: number;
  reset_at: string;
};

type RateLimitRpcRow = {
  ok: boolean;
  remaining: number;
  reset_at: string;
  retry_after_seconds: number;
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

  const { data, error } = await supabase.rpc("check_rate_limit", {
    p_key: input.key,
    p_limit: input.limit,
    p_window_seconds: Math.max(Math.ceil(input.windowMs / 1000), 1),
  });

  if (error) {
    console.warn("[Study Atlas] Supabase rate limit RPC fallback:", error.message);
    return checkSupabaseTableRateLimit(input);
  }

  const rows = data as RateLimitRpcRow[] | null;
  const row = rows?.[0];

  if (!row) {
    console.warn("[Study Atlas] Supabase rate limit RPC fallback: empty response");
    return checkSupabaseTableRateLimit(input);
  }

  return {
    ok: row.ok,
    remaining: Math.max(row.remaining, 0),
    resetAt: new Date(row.reset_at).getTime(),
    retryAfterSeconds: Math.max(row.retry_after_seconds, 1),
    source: "supabase",
  };
}

async function checkSupabaseTableRateLimit(input: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    return checkMemoryRateLimit(input);
  }

  const now = Date.now();
  await supabase
    .from("rate_limits")
    .delete()
    .lte("reset_at", new Date(now - 60 * 60 * 1000).toISOString());

  const { data: existing, error: readError } = await supabase
    .from("rate_limits")
    .select("key,count,reset_at")
    .eq("key", input.key)
    .maybeSingle<RateLimitRow>();

  if (readError) {
    console.warn("[Study Atlas] Supabase rate limit table fallback:", readError.message);
    return checkMemoryRateLimit(input);
  }

  const existingResetAt = existing ? new Date(existing.reset_at).getTime() : 0;
  const resetAt = existing && existingResetAt > now ? existingResetAt : now + input.windowMs;
  const count = existing && existingResetAt > now ? existing.count + 1 : 1;
  const payload = {
    key: input.key,
    count,
    reset_at: new Date(resetAt).toISOString(),
    updated_at: new Date(now).toISOString(),
  };
  const query = existing
    ? supabase.from("rate_limits").update(payload).eq("key", input.key)
    : supabase.from("rate_limits").insert(payload);
  const { error: writeError } = await query;

  if (writeError) {
    console.warn("[Study Atlas] Supabase rate limit memory fallback:", writeError.message);
    return checkMemoryRateLimit(input);
  }

  return {
    ok: count <= input.limit,
    remaining: Math.max(input.limit - count, 0),
    resetAt,
    retryAfterSeconds: Math.max(Math.ceil((resetAt - now) / 1000), 1),
    source: "supabase",
  };
}

export function rateLimitKey(request: Request, scope: string, identifier: string) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "unknown";

  return `${scope}:${identifier.toLowerCase()}:${ip}`;
}
