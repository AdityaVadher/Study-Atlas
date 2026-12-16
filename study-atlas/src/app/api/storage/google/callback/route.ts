import {
  ensureStudyAtlasDriveFolder,
  exchangeGoogleDriveCode,
} from "@/lib/google-drive-oauth";
import { requireCurrentAccountUser } from "@/lib/auth";
import {
  setSupabaseUserStoragePreference,
  upsertSupabaseUserDriveConnection,
} from "@/lib/supabase-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function html(content: string, status = 200) {
  return new Response(content, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function page(body: string) {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Google Drive Connected - Study Atlas</title>
    <style>
      body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #111827; }
      main { max-width: 760px; margin: 8vh auto; padding: 32px; background: white; border: 1px solid #e5e7eb; border-radius: 18px; box-shadow: 0 24px 70px rgba(15, 23, 42, 0.08); }
      h1 { margin: 0 0 12px; font-size: 28px; }
      p { color: #4b5563; line-height: 1.6; }
      a { color: #2563eb; font-weight: 700; }
    </style>
  </head>
  <body><main>${body}</main></body>
</html>`;
}

export async function GET(request: Request) {
  const user = await requireCurrentAccountUser();
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (state && state !== user.id) {
    return html(page("<h1>Google Drive setup failed</h1><p>Account session changed during setup. Start again from settings.</p>"), 400);
  }

  if (error) {
    return html(page(`<h1>Google Drive setup stopped</h1><p>${escapeHtml(error)}</p>`), 400);
  }

  if (!code) {
    return html(page("<h1>Missing authorization code</h1><p>Restart setup from <code>/api/storage/google/setup</code>.</p>"), 400);
  }

  try {
    const exchanged = await exchangeGoogleDriveCode(code);
    const folderId = await ensureStudyAtlasDriveFolder(exchanged.refreshToken);
    await upsertSupabaseUserDriveConnection({
      userId: user.id,
      refreshToken: exchanged.refreshToken,
      folderId,
      email: exchanged.email,
    });
    await setSupabaseUserStoragePreference(user.id, "google-drive");

    return html(page(`
      <h1>Google Drive connected</h1>
      <p>Study Atlas will now save new uploaded and exported files to your own Google Drive folder.</p>
      <p>Connected account: <strong>${escapeHtml(exchanged.email ?? "Google Drive")}</strong></p>
      <p><a href="/account#settings">Return to settings</a></p>
    `));
  } catch (setupError) {
    return html(
      page(`<h1>Google Drive setup failed</h1><p>${escapeHtml(setupError instanceof Error ? setupError.message : "Unknown error")}</p>`),
      400,
    );
  }
}
