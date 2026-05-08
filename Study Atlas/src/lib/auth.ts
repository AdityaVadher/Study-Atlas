import "server-only";

import type { User as SupabaseUser } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { timingSafeEqual, randomBytes, scryptSync, createHash } from "node:crypto";
import { z } from "zod";

import {
  createEmailVerification,
  createUser,
  deleteExpiredEmailVerifications,
  deleteExpiredUserSessions,
  deleteUserSessionByTokenHash,
  deleteUserSessionsByUserId,
  getAccountUserBySessionTokenHash,
  getEmailVerificationByEmail,
  getUserByEmail,
  insertUserSession,
  markEmailVerificationConsumed,
  updateUserPasswordHash,
} from "@/lib/db";
import { sendOtpEmail } from "@/lib/mail";
import { createSupabaseAdminClient, createSupabaseAnonClient, getSiteUrl, isSupabaseConfigured } from "@/lib/supabase";
import type { AccountUser } from "@/lib/types";

const sessionCookieName = "study_atlas_session";
const supabaseAccessCookieName = "study_atlas_supabase_access";
const supabaseRefreshCookieName = "study_atlas_supabase_refresh";
const sessionDays = 30;
const otpMinutes = 10;

const credentialsSchema = z.object({
  email: z.string().trim().email("Use a valid email address.").max(254),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(2, "Add your name.").max(80),
});

const localVerifyRegistrationSchema = credentialsSchema.extend({
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

const supabaseVerifyRegistrationSchema = z.object({
  email: z.string().trim().email("Use a valid email address.").max(254),
  token: z.string().trim().min(4, "Enter the verification code.").max(20).optional(),
  otp: z.string().trim().min(4, "Enter the verification code.").max(20).optional(),
});

const requestPasswordResetSchema = z.object({
  email: z.string().trim().email("Use a valid email address.").max(254),
});

const confirmPasswordResetSchema = credentialsSchema.extend({
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

async function syncSupabaseProfile(input: {
  id: string;
  email: string;
  name: string;
  createdAt?: string | null;
}) {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    return;
  }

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
    console.warn("[Study Atlas] Supabase profile sync skipped:", error.message);
  }
}

async function accountFromSupabase(input: {
  id: string;
  email?: string | null;
  name?: string | null;
  createdAt?: string | null;
}): Promise<AccountUser> {
  const email = input.email?.toLowerCase() || "";
  const name = input.name || email.split("@")[0] || "Study Atlas User";
  await syncSupabaseProfile({ id: input.id, email, name, createdAt: input.createdAt });

  return {
    id: input.id,
    name,
    email,
    createdAt: input.createdAt ?? new Date().toISOString(),
    lastSignedInAt: new Date().toISOString(),
  };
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

  for (const name of [supabaseAccessCookieName, supabaseRefreshCookieName]) {
    cookieStore.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: new Date(0),
    });
  }
}

function accountFromSupabaseUser(user: SupabaseUser): Promise<AccountUser> {
  return accountFromSupabase({
    id: user.id,
    email: user.email,
    name: typeof user.user_metadata.name === "string" ? user.user_metadata.name : null,
    createdAt: user.created_at,
  });
}

function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string) {
  const [, salt, stored] = storedHash.split(":");

  if (!salt || !stored) {
    return false;
  }

  const derived = hashPassword(password, salt).split(":")[2];
  const storedBuffer = Buffer.from(stored, "hex");
  const derivedBuffer = Buffer.from(derived, "hex");

  return storedBuffer.length === derivedBuffer.length && timingSafeEqual(storedBuffer, derivedBuffer);
}

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function createSessionToken() {
  return randomBytes(32).toString("base64url");
}

function hashOtp(email: string, otp: string) {
  return createHash("sha256").update(`${email.toLowerCase()}:${otp}`).digest("hex");
}

function createOtp() {
  return String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();

  cookieStore.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

async function createSession(userId: string) {
  deleteExpiredUserSessions();

  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000);

  insertUserSession({
    userId,
    tokenHash: hashSessionToken(token),
    expiresAt: expiresAt.toISOString(),
  });

  await setSessionCookie(token, expiresAt);
}

export async function requestRegistrationOtp(input: unknown) {
  const parsed = registerSchema.parse(input);
  const email = parsed.email.toLowerCase();

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAnonClient();
    const response = await supabase?.auth.signUp({
      email,
      password: parsed.password,
      options: {
        emailRedirectTo: `${getSiteUrl()}/account`,
        data: { name: parsed.name },
      },
    });

    if (response?.error) {
      throw new Error(response.error.message);
    }

    return {
      email,
      expiresAt: new Date(Date.now() + otpMinutes * 60 * 1000).toISOString(),
      delivery: "supabase",
    };
  }

  deleteExpiredEmailVerifications();

  if (getUserByEmail(email)) {
    throw new Error("An account already exists for that email.");
  }

  const otp = createOtp();
  const expiresAt = new Date(Date.now() + otpMinutes * 60 * 1000);

  createEmailVerification({
    name: parsed.name,
    email,
    passwordHash: hashPassword(parsed.password),
    otpHash: hashOtp(email, otp),
    expiresAt: expiresAt.toISOString(),
  });

  const mail = await sendOtpEmail({
    to: email,
    name: parsed.name,
    otp,
    expiresInMinutes: otpMinutes,
  });

  return {
    email,
    expiresAt: expiresAt.toISOString(),
    delivery: mail.mode,
  };
}

export async function verifyRegistrationOtp(input: unknown): Promise<AccountUser> {
  if (isSupabaseConfigured()) {
    const parsed = supabaseVerifyRegistrationSchema.parse(input);
    const email = parsed.email.toLowerCase();
    const supabase = createSupabaseAnonClient();
    const response = await supabase?.auth.verifyOtp({
      email,
      token: parsed.token ?? parsed.otp ?? "",
      type: "signup",
    });

    if (response?.error || !response?.data.user) {
      throw new Error(response?.error?.message ?? "Account could not be verified.");
    }

    if (response.data.session) {
      await setSupabaseSessionCookies(response.data.session);
    }

    return await accountFromSupabaseUser(response.data.user);
  }

  const parsed = localVerifyRegistrationSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const verification = getEmailVerificationByEmail(email);

  if (!verification || verification.consumed_at) {
    throw new Error("Request a fresh verification code first.");
  }

  if (new Date(verification.expires_at).getTime() <= Date.now()) {
    deleteExpiredEmailVerifications();
    throw new Error("That code has expired. Request a new one.");
  }

  const expected = Buffer.from(verification.otp_hash, "hex");
  const actual = Buffer.from(hashOtp(email, parsed.otp), "hex");

  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new Error("The verification code is incorrect.");
  }

  if (getUserByEmail(email)) {
    markEmailVerificationConsumed(verification.id);
    throw new Error("An account already exists for that email.");
  }

  const user = createUser({
    name: verification.name,
    email,
    passwordHash: verification.password_hash,
  });

  if (!user) {
    throw new Error("Account could not be created.");
  }

  markEmailVerificationConsumed(verification.id);
  await createSession(user.id);
  return user;
}

export async function registerAccount(input: unknown): Promise<AccountUser> {
  return verifyRegistrationOtp(input);
}

export async function signInAccount(input: unknown): Promise<AccountUser> {
  const parsed = credentialsSchema.parse(input);

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAnonClient();
    const response = await supabase?.auth.signInWithPassword({
      email: parsed.email.toLowerCase(),
      password: parsed.password,
    });

    if (response?.error || !response?.data.user) {
      throw new Error(response?.error?.message ?? "Email or password is incorrect.");
    }

    if (!response.data.session) {
      throw new Error("Supabase did not return a session.");
    }

    await setSupabaseSessionCookies(response.data.session);
    return await accountFromSupabaseUser(response.data.user);
  }

  const user = getUserByEmail(parsed.email);

  if (!user || !verifyPassword(parsed.password, user.password_hash)) {
    throw new Error("Email or password is incorrect.");
  }

  await createSession(user.id);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.created_at,
    lastSignedInAt: user.last_signed_in_at,
  };
}

export async function requestPasswordReset(input: unknown) {
  const parsed = requestPasswordResetSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const user = getUserByEmail(email);
  const expiresAt = new Date(Date.now() + otpMinutes * 60 * 1000);

  deleteExpiredEmailVerifications();

  if (!user) {
    return {
      email,
      expiresAt: expiresAt.toISOString(),
      delivery: "suppressed",
    };
  }

  const otp = createOtp();

  createEmailVerification({
    name: user.name,
    email,
    passwordHash: "password-reset:pending",
    otpHash: hashOtp(email, otp),
    expiresAt: expiresAt.toISOString(),
  });

  const mail = await sendOtpEmail({
    to: email,
    name: user.name,
    otp,
    expiresInMinutes: otpMinutes,
  });

  return {
    email,
    expiresAt: expiresAt.toISOString(),
    delivery: mail.mode,
  };
}

export async function confirmPasswordReset(input: unknown) {
  const parsed = confirmPasswordResetSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const verification = getEmailVerificationByEmail(email);

  if (!verification || verification.consumed_at) {
    throw new Error("Request a fresh password reset code first.");
  }

  if (new Date(verification.expires_at).getTime() <= Date.now()) {
    deleteExpiredEmailVerifications();
    throw new Error("That code has expired. Request a new one.");
  }

  const expected = Buffer.from(verification.otp_hash, "hex");
  const actual = Buffer.from(hashOtp(email, parsed.otp), "hex");

  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new Error("The reset code is incorrect.");
  }

  const user = getUserByEmail(email);

  if (!user) {
    markEmailVerificationConsumed(verification.id);
    return { ok: true };
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();

    if (!supabase) {
      throw new Error("Password reset is not configured. Set the Supabase service role key.");
    }

    const response = await supabase?.auth.admin.updateUserById(user.id, {
      password: parsed.password,
    });

    if (response?.error) {
      throw new Error(response.error.message);
    }

    updateUserPasswordHash(user.id, "supabase:managed");
  } else {
    updateUserPasswordHash(user.id, hashPassword(parsed.password));
  }

  markEmailVerificationConsumed(verification.id);
  deleteUserSessionsByUserId(user.id);

  return { ok: true };
}

export async function getCurrentAccountUser() {
  const cookieStore = await cookies();

  if (isSupabaseConfigured()) {
    const accessToken = cookieStore.get(supabaseAccessCookieName)?.value;

    if (accessToken) {
      const supabase = createSupabaseAnonClient();
      const response = await supabase?.auth.getUser(accessToken);

      if (response?.data.user && !response.error) {
        return await accountFromSupabaseUser(response.data.user);
      }
    }
  }

  const token = cookieStore.get(sessionCookieName)?.value;

  if (!token) {
    return null;
  }

  deleteExpiredUserSessions();
  return getAccountUserBySessionTokenHash(hashSessionToken(token));
}

export async function requireCurrentAccountUser() {
  const user = await getCurrentAccountUser();

  if (!user) {
    throw new Error("Sign in to use this workspace.");
  }

  return user;
}

export async function signOutAccount() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;

  if (token) {
    deleteUserSessionByTokenHash(hashSessionToken(token));
  }

  await clearSupabaseSessionCookies();
  cookieStore.delete(sessionCookieName);
}
