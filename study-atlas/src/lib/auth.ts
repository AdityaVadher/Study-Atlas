import "server-only";

import type { User as SupabaseUser } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { z } from "zod";

import { createSupabaseAdminClient, createSupabaseAnonClient, getSiteUrl } from "@/lib/supabase";
import type { AccountUser } from "@/lib/types";

const legacySessionCookieName = "study_atlas_session";
const supabaseAccessCookieName = "study_atlas_supabase_access";
const supabaseRefreshCookieName = "study_atlas_supabase_refresh";
const sessionDays = 30;
const otpMinutes = 10;

const credentialsSchema = z.object({
  email: z.string().trim().email("Use a valid email address.").max(254),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(2).max(80).optional(),
});

const emailCode = z.string().trim().regex(/^\d{6,10}$/, "Enter the code from your email.");
const verifyRegistrationSchema = z.object({
  email: z.string().trim().email("Use a valid email address.").max(254),
  token: emailCode.optional(),
  otp: emailCode.optional(),
});

const requestPasswordResetSchema = z.object({
  email: z.string().trim().email("Use a valid email address.").max(254),
});

const confirmPasswordResetSchema = credentialsSchema.extend({
  otp: emailCode,
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Add your name.").max(80),
  avatarUrl: z.preprocess(
    (value) => {
      const next = String(value ?? "").trim();
      return next || null;
    },
    z.string().url("Use a valid image URL.").max(500).nullable(),
  ),
});

type SupabaseSignOutScope = "global" | "local" | "others";

function requireSupabaseAnonClient() {
  const supabase = createSupabaseAnonClient();

  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

function requireSupabaseAdminClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

async function revokeSupabaseSessions(accessToken: string | undefined, scope: SupabaseSignOutScope) {
  if (!accessToken) return;

  const supabase = createSupabaseAdminClient();

  if (!supabase) return;

  const { error } = await supabase.auth.admin.signOut(accessToken, scope);

  if (error) {
    console.warn("[Study Atlas] Supabase session revocation failed:", error.message);
  }
}

async function syncSupabaseProfile(input: {
  id: string;
  email: string;
  name: string;
  createdAt?: string | null;
}) {
  const supabase = requireSupabaseAdminClient();
  const { error } = await supabase.from("profiles").upsert(
    {
      id: input.id,
      email: input.email,
      name: input.name,
      created_at: input.createdAt ?? new Date().toISOString(),
      last_signed_in_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    throw new Error(error.message);
  }
}

async function accountFromSupabase(input: {
  id: string;
  email?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  createdAt?: string | null;
  syncProfile?: boolean;
}): Promise<AccountUser> {
  const email = input.email?.toLowerCase() || "";
  const name = input.name || email.split("@")[0] || "Study Atlas User";

  if (input.syncProfile) {
    await syncSupabaseProfile({ id: input.id, email, name, createdAt: input.createdAt });
  }

  return {
    id: input.id,
    name,
    email,
    avatarUrl: input.avatarUrl ?? null,
    createdAt: input.createdAt ?? new Date().toISOString(),
    lastSignedInAt: new Date().toISOString(),
  };
}

function accountFromSupabaseUser(user: SupabaseUser, options: { syncProfile?: boolean } = {}): Promise<AccountUser> {
  return accountFromSupabase({
    id: user.id,
    email: user.email,
    name: typeof user.user_metadata.name === "string" ? user.user_metadata.name : null,
    avatarUrl: typeof user.user_metadata.avatar_url === "string" ? user.user_metadata.avatar_url : null,
    createdAt: user.created_at,
    syncProfile: options.syncProfile,
  });
}

async function setSupabaseSessionCookies(session: {
  access_token: string;
  refresh_token?: string | null;
  expires_at?: number | null;
}) {
  const cookieStore = await cookies();
  const accessExpires = session.expires_at
    ? new Date(session.expires_at * 1000)
    : new Date(Date.now() + 60 * 60 * 1000);

  cookieStore.set(supabaseAccessCookieName, session.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: accessExpires,
  });

  if (session.refresh_token) {
    cookieStore.set(supabaseRefreshCookieName, session.refresh_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000),
    });
  }
}

async function clearSupabaseSessionCookies() {
  const cookieStore = await cookies();

  for (const name of [supabaseAccessCookieName, supabaseRefreshCookieName, legacySessionCookieName]) {
    cookieStore.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: new Date(0),
    });
  }
}

export async function requestRegistrationOtp(input: unknown) {
  const resend = z.object({resend: z.literal(true), email: credentialsSchema.shape.email}).safeParse(input);
  if (resend.success) {
    const {error} = await requireSupabaseAnonClient().auth.resend({
      type: "signup", email: resend.data.email.toLowerCase(),
    });
    if (error) throw new Error(error.message);
    return { delivery: "supabase" };
  }
  const parsed = registerSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const supabase = requireSupabaseAnonClient();
  const response = await supabase.auth.signUp({
    email,
    password: parsed.password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/account`,
      data: { name: parsed.name },
    },
  });

  if (response.error) {
    throw new Error(response.error.message);
  }

  if (response.data.session && response.data.user) {
    await accountFromSupabaseUser(response.data.user, { syncProfile: true });
    await setSupabaseSessionCookies(response.data.session);
    return { signedIn: true };
  }
  return {
    email,
    expiresAt: new Date(Date.now() + otpMinutes * 60 * 1000).toISOString(),
    delivery: "supabase",
  };
}

export async function verifyRegistrationOtp(input: unknown): Promise<AccountUser> {
  const parsed = verifyRegistrationSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const token = emailCode.parse(parsed.token ?? parsed.otp);
  const supabase = requireSupabaseAnonClient();
  const response = await supabase.auth.verifyOtp({ email, token, type: "signup" });

  if (response.error || !response.data.user || !response.data.session) {
    throw new Error(response.error?.message ?? "Account could not be verified.");
  }

  const account = await accountFromSupabaseUser(response.data.user, { syncProfile: true });
  await setSupabaseSessionCookies(response.data.session);
  return account;
}

export async function registerAccount(input: unknown): Promise<AccountUser> {
  return verifyRegistrationOtp(input);
}

export async function signInAccount(input: unknown): Promise<AccountUser> {
  const parsed = credentialsSchema.parse(input);
  const supabase = requireSupabaseAnonClient();
  const response = await supabase.auth.signInWithPassword({
    email: parsed.email.toLowerCase(),
    password: parsed.password,
  });

  if (response.error || !response.data.user || !response.data.session) {
    throw new Error(response.error?.message ?? "Email or password is incorrect.");
  }

  await setSupabaseSessionCookies(response.data.session);
  return accountFromSupabaseUser(response.data.user, { syncProfile: true });
}

export async function updateAccountProfile(userId: string, input: unknown): Promise<AccountUser> {
  const parsed = profileUpdateSchema.parse(input);
  const supabase = requireSupabaseAdminClient();
  const { data, error } = await supabase.auth.admin.updateUserById(userId, {
    user_metadata: {
      name: parsed.name,
      avatar_url: parsed.avatarUrl,
    },
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? "Profile could not be updated.");
  }

  await syncSupabaseProfile({
    id: data.user.id,
    email: data.user.email?.toLowerCase() ?? "",
    name: parsed.name,
    createdAt: data.user.created_at,
  });

  return accountFromSupabaseUser(data.user);
}

export async function requestPasswordReset(input: unknown) {
  const parsed = requestPasswordResetSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const supabase = requireSupabaseAnonClient();
  const response = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getSiteUrl()}/account`,
  });

  if (response.error) {
    throw new Error(response.error.message);
  }

  return {
    email,
    expiresAt: new Date(Date.now() + otpMinutes * 60 * 1000).toISOString(),
    delivery: "supabase",
  };
}

export async function confirmPasswordReset(input: unknown) {
  const parsed = confirmPasswordResetSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const supabase = requireSupabaseAnonClient();
  const verification = await supabase.auth.verifyOtp({
    email,
    token: parsed.otp,
    type: "recovery",
  });

  if (verification.error || !verification.data.user || !verification.data.session) {
    throw new Error(verification.error?.message ?? "Password reset could not be verified.");
  }

  const authedSupabase = createSupabaseAnonClient();

  if (!authedSupabase) {
    throw new Error("Supabase is not configured.");
  }

  const {error: sessionError} = await authedSupabase.auth.setSession({
    access_token: verification.data.session.access_token,
    refresh_token: verification.data.session.refresh_token,
  });
  if (sessionError) throw new Error("Request a fresh reset code.");
  const update = await authedSupabase.auth.updateUser({ password: parsed.password });

  if (update.error) {
    throw new Error(update.error.message);
  }

  await revokeSupabaseSessions(verification.data.session.access_token, "global");
  await clearSupabaseSessionCookies();
  return { ok: true };
}

export async function getCurrentAccountUser(options: { refreshCookies?: boolean } = {}) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(supabaseAccessCookieName)?.value;
  const refreshToken = cookieStore.get(supabaseRefreshCookieName)?.value;
  const supabase = requireSupabaseAnonClient();

  if (accessToken) {
    const response = await supabase.auth.getUser(accessToken);

    if (response.data.user && !response.error) {
      return accountFromSupabaseUser(response.data.user);
    }
  }

  if (refreshToken) {
    const refreshed = await supabase.auth.refreshSession({ refresh_token: refreshToken });

    if (refreshed.data.user && refreshed.data.session && !refreshed.error) {
      if (options.refreshCookies) {
        await setSupabaseSessionCookies(refreshed.data.session);
      }

      return accountFromSupabaseUser(refreshed.data.user);
    }
  }

  return null;
}

export async function requireCurrentAccountUser() {
  const user = await getCurrentAccountUser({ refreshCookies: true });

  if (!user) {
    throw new Error("Sign in to use this workspace.");
  }

  return user;
}

export async function signOutAccount() {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(supabaseAccessCookieName)?.value;

  await revokeSupabaseSessions(accessToken, "global");
  await clearSupabaseSessionCookies();
}

export async function completeGoogleSignIn(user: SupabaseUser, session: {
  access_token: string; refresh_token: string; expires_at?: number;
}) {
  const {data, error} = await requireSupabaseAdminClient().from("profiles")
    .select("id").eq("id", user.id).limit(1);
  if (error) throw new Error("Could not check profile.");
  await accountFromSupabaseUser(user, {syncProfile: true});
  await setSupabaseSessionCookies(session);
  return data.length === 0 ? "/welcome" : "/";
}
