"use client";

import {
  Camera,
  CheckCircle2,
  KeyRound,
  LockKeyhole,
  LogOut,
  ShieldAlert,
  Shuffle,
  Target,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { StoragePreferenceCard, type StoragePayload } from "@/components/storage-preference-card";
import { trackStudyAtlasEvent } from "@/lib/client-analytics";
import type { AccountUser, AppSettings } from "@/lib/types";

type AuthMode = "sign-in" | "register" | "reset";
type PendingRegistration = {
  name: string;
  email: string;
  password: string;
  expiresAt: string;
};
type PendingPasswordReset = {
  email: string;
  expiresAt: string;
};

const RECENT_ACCOUNTS_KEY = "study-atlas-recent-accounts";
const SWITCH_EMAIL_KEY = "study-atlas-switch-email";

function fieldValue(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function readRecentAccounts() {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_ACCOUNTS_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.map((item) => normalizeEmail(String(item))).filter(Boolean).slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function AccountAccess({
  user,
  settings,
  storage,
}: {
  user: AccountUser | null;
  settings?: AppSettings | null;
  storage?: StoragePayload | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [pendingPasswordReset, setPendingPasswordReset] = useState<PendingPasswordReset | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [recentAccounts, setRecentAccounts] = useState<string[]>([]);
  const [prefillEmail, setPrefillEmail] = useState("");
  const [switchEmail, setSwitchEmail] = useState("");
  const [isPending, startTransition] = useTransition();

  function rememberRecentAccount(email: string) {
    const normalized = normalizeEmail(email);
    if (!normalized || typeof window === "undefined") return;

    const next = [normalized, ...readRecentAccounts().filter((account) => account !== normalized)].slice(0, 5);
    window.localStorage.setItem(RECENT_ACCOUNTS_KEY, JSON.stringify(next));
    setRecentAccounts(next);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRecentAccounts(readRecentAccounts());

      const nextPrefill = window.localStorage.getItem(SWITCH_EMAIL_KEY) ?? "";
      window.localStorage.removeItem(SWITCH_EMAIL_KEY);
      if (nextPrefill) {
        setPrefillEmail(normalizeEmail(nextPrefill));
        setMode("sign-in");
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (user?.email) {
      const timer = window.setTimeout(() => rememberRecentAccount(user.email), 0);
      return () => window.clearTimeout(timer);
    }
  }, [user?.email]);

  function submit(endpoint: string, body: Record<string, string>, onSuccess?: (payload: Record<string, unknown>) => void) {
    setMessage(null);
    startTransition(async () => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as Record<string, unknown> & { error?: string };

      if (!response.ok) {
        trackStudyAtlasEvent("auth_action_failed", { endpoint });
        setMessage(payload.error ?? "Something went wrong.");
        return;
      }

      trackStudyAtlasEvent("auth_action_completed", { endpoint });
      onSuccess?.(payload);
      if (!onSuccess) {
        router.replace("/");
        router.refresh();
      }
    });
  }

  function handleSignIn(formData: FormData) {
    const email = fieldValue(formData, "email");
    submit("/api/auth/sign-in", {
      email,
      password: fieldValue(formData, "password"),
    }, () => {
      rememberRecentAccount(email);
      router.replace("/");
      router.refresh();
    });
  }

  function handleRegister(formData: FormData) {
    const next = {
      name: fieldValue(formData, "name"),
      email: fieldValue(formData, "email"),
      password: fieldValue(formData, "password"),
    };

    submit("/api/auth/register", next, (payload) => {
      const verification = payload.verification as { expiresAt?: string; delivery?: string } | undefined;
      setPendingRegistration({ ...next, expiresAt: verification?.expiresAt ?? "" });
      setMessage(
        verification?.delivery === "development-log"
          ? "Verification code generated. In development, check the terminal for the OTP."
          : "Verification code sent. Enter it below to finish creating your account.",
      );
    });
  }

  function handleVerifyOtp(formData: FormData) {
    if (!pendingRegistration) return;
    submit("/api/auth/verify-registration", {
      email: pendingRegistration.email,
      password: pendingRegistration.password,
      otp: fieldValue(formData, "otp"),
    }, () => {
      rememberRecentAccount(pendingRegistration.email);
      router.replace("/onboarding");
      router.refresh();
    });
  }

  function handlePasswordResetRequest(formData: FormData) {
    const email = fieldValue(formData, "email");

    submit("/api/auth/request-password-reset", { email }, (payload) => {
      const reset = payload.reset as { expiresAt?: string; delivery?: string } | undefined;
      setPendingPasswordReset({ email, expiresAt: reset?.expiresAt ?? "" });
      setMessage(
        reset?.delivery === "development-log"
          ? "Reset code generated. In development, check the terminal for the OTP."
          : "If this email has an account, a reset code has been sent.",
      );
    });
  }

  function handlePasswordResetConfirm(formData: FormData) {
    if (!pendingPasswordReset) return;
    submit(
      "/api/auth/confirm-password-reset",
      {
        email: pendingPasswordReset.email,
        otp: fieldValue(formData, "otp"),
        password: fieldValue(formData, "password"),
      },
      () => {
        setPendingPasswordReset(null);
        setMode("sign-in");
        setMessage("Password reset complete. Sign in with the new password.");
      },
    );
  }

  function handleSignOut() {
    setMessage(null);
    startTransition(async () => {
      await fetch("/api/auth/sign-out", { method: "POST" });
      trackStudyAtlasEvent("auth_action_completed", { endpoint: "/api/auth/sign-out" });
      router.refresh();
    });
  }

  function handleSwitchAccount(email?: string) {
    setMessage(null);
    const normalized = normalizeEmail(email ?? "");
    if (!normalized) {
      startTransition(async () => {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(SWITCH_EMAIL_KEY, "");
        }
        await fetch("/api/auth/sign-out", { method: "POST" });
        trackStudyAtlasEvent("account_add_started");
        setMode("sign-in");
        setPrefillEmail("");
        router.refresh();
      });
      return;
    }

    setSwitchEmail(normalized);
  }

  function handleInlineAccountSwitch(formData: FormData) {
    const email = fieldValue(formData, "switchEmail");
    const password = fieldValue(formData, "switchPassword");

    submit("/api/auth/sign-in", { email, password }, () => {
      rememberRecentAccount(email);
      trackStudyAtlasEvent("account_switch_completed");
      router.replace("/");
      router.refresh();
    });
  }

  function handleProfileUpdate(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fieldValue(formData, "name"),
          avatarUrl: fieldValue(formData, "avatarUrl"),
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        trackStudyAtlasEvent("profile_update_failed");
        setMessage(payload.error ?? "Profile could not be saved.");
        return;
      }

      trackStudyAtlasEvent("profile_updated");
      setMessage("Profile saved.");
      router.refresh();
    });
  }

  function handleDeletionRequest(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const response = await fetch("/api/account/deletion-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation: fieldValue(formData, "confirmation"),
          reason: fieldValue(formData, "reason"),
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        trackStudyAtlasEvent("account_deletion_request_failed");
        setMessage(payload.error ?? "Deletion request could not be logged.");
        return;
      }

      trackStudyAtlasEvent("account_deletion_requested");
      setMessage("Account deletion request logged. We will review it before deleting any data.");
      router.refresh();
    });
  }

  if (user) {
    const targetRows = [
      ["Daily focus", `${settings?.dailyFocusMinutes ?? 120} minutes`],
      ["Weekly reviews", `${settings?.weeklyReviewTarget ?? 80} cards`],
      ["Pomodoro blocks", `${settings?.weeklyPomodoroTarget ?? 10} sessions`],
    ];
    const normalizedCurrentEmail = normalizeEmail(user.email);
    const switchableAccounts = recentAccounts.filter((account) => account !== normalizedCurrentEmail);

    return (
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5">
          <form action={handleProfileUpdate} className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className="grid h-16 w-16 place-items-center overflow-hidden rounded-full bg-black bg-cover bg-center text-xl font-black text-white ring-4 ring-white/60 dark:bg-white dark:text-black dark:ring-white/10"
                  style={user.avatarUrl ? { backgroundImage: `url(${user.avatarUrl})` } : undefined}
                  aria-label="Profile photo"
                >
                  {user.avatarUrl ? null : user.name.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-[color:var(--accent)]" />
                    <h3 className="text-2xl font-semibold">User profile</h3>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[color:var(--muted)]">Your visible identity and account details.</p>
                </div>
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="no-control-motion inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm font-bold"
              >
                <Camera className="h-4 w-4" />
                {isPending ? "Saving..." : "Save profile"}
              </button>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <label className="grid gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <span className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Display name</span>
                <input name="name" required minLength={2} defaultValue={user.name} className="bg-transparent text-sm font-semibold" />
              </label>
              <label className="grid gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <span className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Profile photo URL</span>
                <input name="avatarUrl" type="url" defaultValue={user.avatarUrl ?? ""} placeholder="https://..." className="bg-transparent text-sm font-semibold" />
              </label>
              <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4 md:col-span-2">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Signed in as</p>
                <p className="mt-2 break-all text-sm font-semibold">{user.email}</p>
              </div>
            </div>
            {message ? (
              <p className="mt-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold text-[color:var(--foreground-soft)]">
                {message}
              </p>
            ) : null}
          </form>

          <div className="grid gap-4">
            <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-[color:var(--accent)]" />
                <h3 className="text-xl font-semibold">Targets</h3>
              </div>
              <div className="mt-4 grid gap-3">
                {targetRows.map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">{label}</p>
                    <p className="mt-1 text-lg font-semibold">{value}</p>
                  </div>
                ))}
              </div>
              <a href="/settings" className="no-control-motion mt-4 inline-flex rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold">
                Edit targets
              </a>
            </div>
          </div>

          {storage ? <StoragePreferenceCard initial={storage} /> : null}
        </div>

        <div className="grid gap-5">
          <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
            <div className="flex items-center gap-2">
              <Shuffle className="h-5 w-5 text-[color:var(--accent)]" />
              <h3 className="text-lg font-semibold">Quick account switch</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
              Choose a remembered account and enter its password here to switch the active secure session.
            </p>
            <div className="mt-4 grid gap-2">
              <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--accent-soft)] px-4 py-3">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Current</p>
                <p className="mt-1 break-all text-sm font-semibold">{user.email}</p>
              </div>
              {switchableAccounts.map((account) => (
                <button
                  key={account}
                  type="button"
                  onClick={() => handleSwitchAccount(account)}
                  disabled={isPending}
                  className={`no-control-motion rounded-xl border px-4 py-3 text-left text-sm font-semibold transition hover:border-[color:var(--accent)] disabled:opacity-60 ${
                    switchEmail === account
                      ? "border-[color:var(--accent)] bg-[color:var(--accent-soft)]"
                      : "border-[color:var(--border-soft)] bg-[color:var(--panel)]"
                  }`}
                >
                  {account}
                </button>
              ))}
              {switchableAccounts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[color:var(--border-soft)] px-4 py-3 text-sm font-semibold text-[color:var(--muted)]">
                  Other accounts will appear here after they sign in once on this browser.
                </p>
              ) : null}
            </div>
            {switchEmail ? (
              <form action={handleInlineAccountSwitch} className="mt-4 grid gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-3">
                <input type="hidden" name="switchEmail" value={switchEmail} />
                <p className="break-all text-xs font-bold uppercase tracking-[0.14em] text-[color:var(--muted)]">
                  Switch to {switchEmail}
                </p>
                <input
                  name="switchPassword"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Password"
                  className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSwitchEmail("")}
                    className="no-control-motion rounded-xl border border-[color:var(--border-soft)] px-3 py-2 text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="no-control-motion rounded-xl bg-[color:var(--accent)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {isPending ? "Switching..." : "Switch"}
                  </button>
                </div>
              </form>
            ) : null}
            <button
              type="button"
              onClick={() => handleSwitchAccount("")}
              disabled={isPending}
              className="no-control-motion mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold transition hover:border-[color:var(--accent)] disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              Add another account
            </button>
          </div>

          <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
            <h3 className="text-lg font-semibold">Session</h3>
            <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
              Your session is stored in secure HTTP-only cookies and backed by Supabase Auth.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isPending}
              className="no-control-motion mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold transition hover:border-[color:var(--accent)] disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>

          <form
            action={handleDeletionRequest}
            className="rounded-[1.5rem] border border-red-500/20 bg-red-50/70 p-6 shadow-[0_18px_50px_var(--shadow-color)] dark:bg-red-950/15"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-300" />
              <h3 className="text-lg font-semibold">Account deletion</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
              Request deletion of your account and Study Atlas data. This first logs a review request;
              it does not instantly delete your account.
            </p>
            <label className="mt-4 grid gap-2 text-sm font-semibold">
              <span>Reason, optional</span>
              <textarea
                name="reason"
                rows={3}
                maxLength={1000}
                placeholder="Anything we should know before processing?"
                className="resize-none rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-sm"
              />
            </label>
            <label className="mt-3 grid gap-2 text-sm font-semibold">
              <span>Type DELETE to confirm</span>
              <input
                name="confirmation"
                autoComplete="off"
                placeholder="DELETE"
                className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={isPending}
              className="no-control-motion mt-4 inline-flex w-full items-center justify-center rounded-xl border border-red-500/35 bg-white/65 px-4 py-3 text-sm font-bold text-red-700 transition hover:border-red-500 disabled:opacity-60 dark:bg-white/8 dark:text-red-200"
            >
              {isPending ? "Logging request..." : "Request account deletion"}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
        <div className="flex items-center gap-3">
          {pendingRegistration ? (
            <KeyRound className="h-5 w-5 text-[color:var(--accent)]" />
          ) : pendingPasswordReset || mode === "reset" ? (
            <KeyRound className="h-5 w-5 text-[color:var(--accent)]" />
          ) : mode === "sign-in" ? (
            <LockKeyhole className="h-5 w-5 text-[color:var(--accent)]" />
          ) : (
            <UserPlus className="h-5 w-5 text-[color:var(--accent)]" />
          )}
          <h3 className="text-2xl font-semibold">
            {pendingRegistration
              ? "Verify email"
              : pendingPasswordReset
                ? "Reset password"
                : mode === "sign-in"
                  ? "Sign in"
                  : mode === "reset"
                    ? "Reset password"
                    : "Create account"}
          </h3>
        </div>

        {!pendingRegistration && !pendingPasswordReset ? (
          <div className="mt-5 grid grid-cols-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode("sign-in");
                setMessage(null);
              }}
              className={`rounded-lg px-3 py-2 transition ${mode === "sign-in" ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--muted)]"}`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setMessage(null);
              }}
              className={`rounded-lg px-3 py-2 transition ${mode === "register" ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--muted)]"}`}
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("reset");
                setMessage(null);
              }}
              className={`rounded-lg px-3 py-2 transition ${mode === "reset" ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--muted)]"}`}
            >
              Reset
            </button>
          </div>
        ) : null}

        {pendingRegistration ? (
          <form action={handleVerifyOtp} className="mt-5 grid gap-3">
            <p className="text-sm leading-6 text-[color:var(--muted)]">
              Enter the 6-digit code sent to {pendingRegistration.email}. The account is created only after this step.
            </p>
            <input
              name="otp"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="6-digit OTP"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            {message ? (
              <p className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold text-[color:var(--foreground-soft)]">
                {message}
              </p>
            ) : null}
            <button type="submit" disabled={isPending} className="rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {isPending ? "Verifying..." : "Verify and create account"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingRegistration(null);
                setMessage(null);
              }}
              className="rounded-xl border border-[color:var(--border-soft)] px-4 py-3 text-sm font-semibold text-[color:var(--foreground-soft)]"
            >
              Start over
            </button>
          </form>
        ) : pendingPasswordReset ? (
          <form action={handlePasswordResetConfirm} className="mt-5 grid gap-3">
            <p className="text-sm leading-6 text-[color:var(--muted)]">
              Enter the 6-digit code sent to {pendingPasswordReset.email}, then choose a new password.
            </p>
            <input
              name="otp"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="6-digit reset code"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <input name="password" type="password" required minLength={8} placeholder="New password" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]" />
            {message ? (
              <p className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold text-[color:var(--foreground-soft)]">
                {message}
              </p>
            ) : null}
            <button type="submit" disabled={isPending} className="rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {isPending ? "Resetting..." : "Reset password"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingPasswordReset(null);
                setMessage(null);
                setMode("sign-in");
              }}
              className="rounded-xl border border-[color:var(--border-soft)] px-4 py-3 text-sm font-semibold text-[color:var(--foreground-soft)]"
            >
              Back to sign in
            </button>
          </form>
        ) : (
          <form action={mode === "sign-in" ? handleSignIn : mode === "reset" ? handlePasswordResetRequest : handleRegister} className="mt-5 grid gap-3">
            {mode === "register" ? (
              <input name="name" required minLength={2} placeholder="Name" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]" />
            ) : null}
            <input
              key={`${mode}-${prefillEmail}`}
              name="email"
              type="email"
              required
              defaultValue={mode === "sign-in" ? prefillEmail : ""}
              placeholder="Email"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            {mode !== "reset" ? (
              <input name="password" type="password" required minLength={8} placeholder="Password" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]" />
            ) : null}
            {message ? <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600">{message}</p> : null}
            <button type="submit" disabled={isPending} className="rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {isPending ? "Working..." : mode === "sign-in" ? "Sign in" : mode === "reset" ? "Send reset code" : "Send OTP"}
            </button>
          </form>
        )}
      </div>

      <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
        <h3 className="text-2xl font-semibold">Verified account backend</h3>
        <div className="mt-5 grid gap-3 text-sm leading-6 text-[color:var(--muted)]">
          <p>New accounts must verify their email with a time-limited OTP before the account is created.</p>
          <p>Signing in creates a revocable 30-day session stored in an HTTP-only cookie.</p>
          <p>In development, OTPs are printed to the server terminal unless email delivery is configured.</p>
        </div>
      </div>
    </section>
  );
}
