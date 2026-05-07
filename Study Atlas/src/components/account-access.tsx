"use client";

import { CheckCircle2, KeyRound, LockKeyhole, LogOut, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AccountUser } from "@/lib/types";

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

function fieldValue(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

export function AccountAccess({ user }: { user: AccountUser | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [pendingPasswordReset, setPendingPasswordReset] = useState<PendingPasswordReset | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
        setMessage(payload.error ?? "Something went wrong.");
        return;
      }

      onSuccess?.(payload);
      if (!onSuccess) {
        router.refresh();
      }
    });
  }

  function handleSignIn(formData: FormData) {
    submit("/api/auth/sign-in", {
      email: fieldValue(formData, "email"),
      password: fieldValue(formData, "password"),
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
      router.refresh();
    });
  }

  if (user) {
    return (
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[color:var(--accent)]" />
            <h3 className="text-2xl font-semibold">Signed in</h3>
          </div>
          <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <dt className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Name</dt>
              <dd className="mt-2 font-semibold">{user.name}</dd>
            </div>
            <div className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
              <dt className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">Email</dt>
              <dd className="mt-2 break-all font-semibold">{user.email}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
          <h3 className="text-lg font-semibold">Session</h3>
          <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
            Your session is stored in an HTTP-only cookie and backed by the local SQLite database.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={isPending}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm font-semibold transition hover:border-[color:var(--accent)] disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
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
            <input name="email" type="email" required placeholder="Email" className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-4 py-3 text-sm outline-none focus:border-[color:var(--accent)]" />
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
