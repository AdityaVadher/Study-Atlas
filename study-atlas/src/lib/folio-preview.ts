/** Temporary design review on this one deployment branch. No application session is created. */
export function isFolioPreview() {
  return process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "codex/atlas-folio" &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL;
}
