import "server-only";

import { getCurrentAccountUser } from "@/lib/auth";
import type { AccountUser } from "@/lib/types";

/** Comma-separated emails allowed to publish official content, e.g. STUDY_ATLAS_ADMIN_EMAILS=you@example.com */
function adminEmails() {
  return new Set(
    (process.env.STUDY_ATLAS_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminUser(user: Pick<AccountUser, "email"> | null | undefined) {
  return Boolean(user?.email && adminEmails().has(user.email.trim().toLowerCase()));
}

/** The signed-in admin, or null for anyone else (signed out or not on the list). */
export async function getCurrentAdminUser(options: { refreshCookies?: boolean } = {}) {
  const user = await getCurrentAccountUser(options);
  return isAdminUser(user) ? user : null;
}

export async function requireAdminUser() {
  // Route handlers can refresh the session cookie; server components can't.
  const user = await getCurrentAdminUser({ refreshCookies: true });

  if (!user) {
    throw new Error("Only Study Atlas admins can do this.");
  }

  return user;
}
