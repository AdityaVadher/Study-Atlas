import "server-only";

import { createClient, type SupabaseClient, type SupportedStorage } from "@supabase/supabase-js";

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

function supabasePublicKey() {
  return env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") || env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

function supabaseAdminKey() {
  return env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY");
}

export function isSupabaseConfigured() {
  return Boolean(env("NEXT_PUBLIC_SUPABASE_URL") && supabasePublicKey());
}

export function getSiteUrl() {
  return env("NEXT_PUBLIC_SITE_URL") || "http://localhost:3000";
}

export function createSupabaseAnonClient(verifierStorage?: SupportedStorage): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), supabasePublicKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: Boolean(verifierStorage),
      ...(verifierStorage && {storage: verifierStorage, flowType: "pkce", detectSessionInUrl: false}),
    },
  });
}

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (!env("NEXT_PUBLIC_SUPABASE_URL") || !supabaseAdminKey()) {
    return null;
  }

  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), supabaseAdminKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function googleEnabled() {
  return process.env.GOOGLE_SIGN_IN_ENABLED === "true" &&
    Boolean(env("NEXT_PUBLIC_SITE_URL")) && isSupabaseConfigured();
}
