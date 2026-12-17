"use client";

import {
  Check,
  CheckCircle2,

  LogOut,
  ShieldAlert,
  Shuffle,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { trackStudyAtlasEvent } from "@/lib/client-analytics";
import type { AccountUser } from "@/lib/types";

type AuthMode = "sign-in" | "register" | "reset";
type PendingRegistration = { email: string };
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
  children,
  google = false,
  googleRetry = false,
}: {
  google?: boolean;
  googleRetry?: boolean;
  user: AccountUser | null;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [pendingPasswordReset, setPendingPasswordReset] = useState<PendingPasswordReset | null>(null);
  const [message, setMessage] = useState<string | null>(googleRetry ? "Google sign-in didn’t finish. Try again or use email." : null);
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

  function submit(endpoint: string, body: Record<string, string | boolean>, onSuccess?: (payload: Record<string, unknown>) => void) {
    setMessage(null);
    startTransition(async () => {
      let response: Response;
      let payload: Record<string, unknown> & { error?: string };
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        payload = await response.json();
      } catch {
        setMessage("We couldn’t reach Study Atlas. Check your connection and try again.");
        return;
      }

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
      email: fieldValue(formData, "email"),
      password: fieldValue(formData, "password"),
    };

    submit("/api/auth/register", next, (payload) => {
      if ((payload.verification as { signedIn?: boolean })?.signedIn) {
        rememberRecentAccount(next.email);
        router.replace("/welcome");
        return;
      }
      setPendingRegistration({ email: next.email });
    });
  }

  function handleVerifyOtp(formData: FormData) {
    if (!pendingRegistration) return;
    submit("/api/auth/verify-registration", {
      email: pendingRegistration.email,
      otp: fieldValue(formData, "otp"),
    }, () => {
      rememberRecentAccount(pendingRegistration.email);
      router.replace("/welcome");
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
    const normalizedCurrentEmail = normalizeEmail(user.email);
    const switchableAccounts = recentAccounts.filter((account) => account !== normalizedCurrentEmail);

    return (
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-5">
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
                    <h1 className="text-2xl font-semibold">User profile</h1>
                  </div>
                  <a className="text-sm underline underline-offset-4" href="#settings">Settings</a>
                </div>
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="no-control-motion inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-2 text-sm font-bold"
              >
                <Check className="h-4 w-4" />
                {isPending ? "Saving..." : "Save profile"}
              </button>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <label className="grid gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <span className="text-[13px] font-medium text-[color:var(--muted)]">Display name</span>
                <input name="name" required minLength={2} defaultValue={user.name} className="bg-transparent text-sm font-semibold" />
              </label>
              <label className="grid gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
                <span className="text-[13px] font-medium text-[color:var(--muted)]">Profile photo URL</span>
                <input name="avatarUrl" type="url" defaultValue={user.avatarUrl ?? ""} placeholder="https://..." className="bg-transparent text-sm font-semibold" />
              </label>
              <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4 md:col-span-2">
                <p className="text-[13px] font-medium text-[color:var(--muted)]">Signed in as</p>
                <p className="mt-2 break-all text-sm font-semibold">{user.email}</p>
              </div>
            </div>
            {message ? (
              <p className="mt-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold text-[color:var(--foreground-soft)]">
                {message}
              </p>
            ) : null}
          </form>

          {children}
        </div>

        <div className="grid min-w-0 content-start gap-5">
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
                <p className="text-[13px] font-medium text-[color:var(--muted)]">Current</p>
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
                <p className="break-all text-[13px] font-medium text-[color:var(--muted)]">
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

          {/* Rarely needed: kept collapsed at the end, like a danger zone. */}
          <details className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-6 py-4">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[color:var(--muted)]">
              <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-300" />
              <h3 className="text-sm font-semibold">Delete account</h3>
            </summary>
          <form action={handleDeletionRequest} className="pb-2">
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
          </details>
        </div>
      </section>
    );
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setMessage(null);
  }

  return (
    <section className="account-entry">
      <div className="account-form">
        <h1 className="headline">
            {pendingRegistration
              ? "Verify email"
              : pendingPasswordReset
                ? "Reset password"
                : mode === "sign-in"
                  ? "Sign in"
                  : mode === "reset"
                    ? "Reset password"
                    : "Create account"}
        </h1>
        {pendingRegistration ? (
          <form action={handleVerifyOtp} className="mt-5 grid gap-3">
            <p className="text-sm leading-6 text-[color:var(--muted)]">
              Enter the code sent to {pendingRegistration.email}.
            </p>
            <input
              name="otp"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="Email code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              placeholder="Email code"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            {message ? (
              <p role="status" className="text-sm font-semibold text-[color:var(--foreground-soft)]">
                {message}
              </p>
            ) : null}
            <button type="submit" disabled={isPending} className="action disabled:opacity-60">
              {isPending ? "Verifying..." : "Verify and create account"}
            </button>
            <button type="button" className="account-link min-h-11" disabled={isPending}
              onClick={() => submit("/api/auth/register", {email: pendingRegistration.email, resend: true},
                () => setMessage("Check your inbox for a fresh code."))}>
              Resend code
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
              Enter the code sent to {pendingPasswordReset.email}, then choose a new password.
            </p>
            <input
              name="otp"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="Email code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              placeholder="Reset code"
              className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]"
            />
            <input name="password" type="password" required minLength={8} placeholder="New password" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]" />
            {message ? (
              <p role="status" className="text-sm font-semibold text-[color:var(--foreground-soft)]">
                {message}
              </p>
            ) : null}
            <button type="submit" disabled={isPending} className="action disabled:opacity-60">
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
          <form action={mode === "sign-in" ? handleSignIn : mode === "reset" ? handlePasswordResetRequest : handleRegister} className="mt-5 grid gap-4">
            {google && mode !== "reset" && (
              <>
                <button type="button" disabled={isPending} className="tool flex min-h-12 justify-center gap-2 rounded-full" onClick={()=>window.location.assign("/api/auth/google/start")}>
                  <span aria-hidden="true" className="text-lg font-bold">G</span> Continue with Google
                </button>
                <span className="text-center text-sm text-[var(--muted)]">or use email</span>
              </>
            )}
            <label>
              Email
              <input
                key={`${mode}-${prefillEmail}`}
                name="email"
                type="email"
                autoComplete="email"
                required
                defaultValue={mode === "sign-in" ? prefillEmail : ""}
              />
            </label>
            {mode !== "reset" && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="access-password">Password</label>
                  {mode === "sign-in" && (
                    <button type="button" className="account-link" onClick={() => switchMode("reset")}>
                      Forgot password?
                    </button>
                  )}
                </div>
                <input id="access-password" name="password" type="password" required minLength={8}
                  autoComplete={mode === "sign-in" ? "current-password" : "new-password"} />
              </div>
            )}
            {message && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{message}</p>}
            <button type="submit" disabled={isPending} className="action mt-1 disabled:opacity-60">
              {isPending ? "Working..." : mode === "sign-in" ? "Sign in" : mode === "reset" ? "Send reset code" : "Send verification code"}
            </button>
            <button type="button" className="account-link min-h-11" onClick={() => switchMode(mode === "sign-in" ? "register" : "sign-in")}>
              {mode === "sign-in" ? "Create account" : "Back to sign in"}
            </button>
          </form>
        )}
      </div>
      <figure className="atlas-showcase min-w-0">
        <figcaption>
          <span className="atlas-showcase-title">Your whole study day, in one calm place.</span>
          <span className="atlas-showcase-sub">
            Plan the day, focus in sessions, review cards and read your notes, all working towards one exam date.
          </span>
        </figcaption>
        {/* A live-styled sketch of the workspace, so it never goes stale like a screenshot. */}
        <div className="showcase-desk" aria-hidden="true">
          <section className="showcase-card showcase-plan">
            <p className="showcase-label">Today · Thu 17</p>
            <div className="showcase-week">
              {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((d, i) => (
                <span key={d} data-on={i === 3 || undefined}>{d.slice(0, 1)}</span>
              ))}
            </div>
            <ul>
              <li data-done><i><Check size={12} /></i>Read Audit sampling notes</li>
              <li data-done><i><Check size={12} /></i>Solve 3 FR lease questions</li>
              <li><i />Review 12 AFM cards</li>
              <li><i />Two focus sessions on DT</li>
              <li><i />Mark tomorrow&apos;s chapters</li>
            </ul>
          </section>
          <section className="showcase-card showcase-focus">
            <p className="showcase-label">Focus</p>
            <strong>25:00</strong>
            <span className="showcase-pill">Start focus</span>
          </section>
          <section className="showcase-card showcase-recall">
            <p className="showcase-label">Cards · AFM</p>
            <q>When does a long forward gain value?</q>
            <div className="showcase-grades">
              <span>Again<small>1m</small></span><span>Hard<small>6m</small></span><span>Good<small>10m</small></span><span>Easy<small>4d</small></span>
            </div>
          </section>
          <section className="showcase-card showcase-exam">
            <p className="showcase-label">CA Final · Jan 2027</p>
            <strong>42 days left</strong>
            {[["FR", 72], ["AFM", 55], ["Audit", 64], ["DT", 38]].map(([code, value]) => (
              <div className="showcase-bar" key={code}><span>{code}</span><b style={{ width: value + "%" }} /></div>
            ))}
          </section>
        </div>
        <ul className="showcase-pillars">
          <li>Plan</li><li>Focus</li><li>Review</li><li>Read &amp; annotate</li><li>Track progress</li>
        </ul>
      </figure>
    </section>
  );
}
