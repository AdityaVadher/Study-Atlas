import "server-only";

import { google } from "googleapis";

const scopes = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/userinfo.email",
];

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

export function getGoogleDriveRedirectUri() {
  return (
    env("GOOGLE_REDIRECT_URI") ||
    "http://localhost:3000/api/storage/google/callback"
  );
}

export function getGoogleDriveOAuthClient() {
  const clientId = env("GOOGLE_CLIENT_ID");
  const clientSecret = env("GOOGLE_CLIENT_SECRET");

  if (!clientId || !clientSecret) {
    throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET before starting Google Drive setup.");
  }

  return new google.auth.OAuth2(clientId, clientSecret, getGoogleDriveRedirectUri());
}

export function getGoogleDriveAuthUrl(state?: string) {
  return getGoogleDriveOAuthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: scopes,
    state,
  });
}

export async function exchangeGoogleDriveCode(code: string) {
  const client = getGoogleDriveOAuthClient();
  const { tokens } = await client.getToken(code);

  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Re-run setup with prompt=consent, or remove the app from your Google account permissions and try again.",
    );
  }

  client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: "v2", auth: client });
  const profile = await oauth2.userinfo.get().catch(() => null);

  return {
    refreshToken: tokens.refresh_token,
    email: profile?.data.email ?? null,
  };
}

export async function ensureStudyAtlasDriveFolder(refreshToken: string) {
  const auth = getGoogleDriveOAuthClient();
  auth.setCredentials({ refresh_token: refreshToken });
  const drive = google.drive({ version: "v3", auth });
  const folderName = env("GOOGLE_DRIVE_APP_FOLDER_NAME") || "Study Atlas";
  const escapedName = folderName.replace(/'/g, "\\'");
  const existing = await drive.files.list({
    q: `mimeType='application/vnd.google-apps.folder' and name='${escapedName}' and trashed=false`,
    spaces: "drive",
    fields: "files(id, name)",
    pageSize: 1,
  });
  const existingId = existing.data.files?.[0]?.id;

  if (existingId) {
    return existingId;
  }

  const created = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
    },
    fields: "id",
  });

  if (!created.data.id) {
    throw new Error("Google Drive did not return a folder ID.");
  }

  return created.data.id;
}
