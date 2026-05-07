import "server-only";

import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { google } from "googleapis";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import {
  getNotesDirectory,
  getUploadsDirectory,
  getUserDriveConnection,
  getUserStoragePreference,
} from "@/lib/db";

type StorageArea = "uploads" | "lecture-notes" | "exports";

type StoredObject = {
  reference: string;
  key: string;
  url: string | null;
  storage: "local" | "s3" | "google-drive";
};

let s3Client: S3Client | null = null;

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

function isS3StorageEnabled() {
  return Boolean(
    env("STUDY_ATLAS_STORAGE_PROVIDER") === "s3" &&
      env("STUDY_ATLAS_S3_BUCKET") &&
      env("STUDY_ATLAS_S3_REGION") &&
      env("STUDY_ATLAS_S3_ACCESS_KEY_ID") &&
      env("STUDY_ATLAS_S3_SECRET_ACCESS_KEY"),
  );
}

function isGoogleDriveStorageEnabled() {
  return Boolean(
    env("STUDY_ATLAS_STORAGE_PROVIDER") === "google-drive" &&
      env("GOOGLE_DRIVE_FOLDER_ID") &&
      env("GOOGLE_CLIENT_ID") &&
      env("GOOGLE_CLIENT_SECRET") &&
      env("GOOGLE_REFRESH_TOKEN"),
  );
}

function s3() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env("STUDY_ATLAS_S3_REGION"),
      endpoint: env("STUDY_ATLAS_S3_ENDPOINT") || undefined,
      forcePathStyle: env("STUDY_ATLAS_S3_FORCE_PATH_STYLE") === "true",
      credentials: {
        accessKeyId: env("STUDY_ATLAS_S3_ACCESS_KEY_ID"),
        secretAccessKey: env("STUDY_ATLAS_S3_SECRET_ACCESS_KEY"),
      },
    });
  }

  return s3Client;
}

function drive(refreshToken = env("GOOGLE_REFRESH_TOKEN")) {
  const auth = new google.auth.OAuth2(
    env("GOOGLE_CLIENT_ID"),
    env("GOOGLE_CLIENT_SECRET"),
  );
  auth.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth });
}

function userDrive(userId: string) {
  const connection = getUserDriveConnection(userId);

  if (!connection) {
    throw new Error("Connect Google Drive before saving files there.");
  }

  return {
    drive: drive(connection.refresh_token),
    folderId: connection.folder_id,
  };
}

function safeFileName(name: string) {
  return name.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "_");
}

function extensionForFileName(name: string, fallback = ".bin") {
  const extension = path.extname(name);
  return extension || fallback;
}

function localDirectoryForArea(area: StorageArea) {
  if (area === "lecture-notes") {
    return getNotesDirectory();
  }

  return getUploadsDirectory();
}

function objectKey(area: StorageArea, fileName: string) {
  const prefix = env("STUDY_ATLAS_S3_PREFIX") || "study-atlas";
  return `${prefix}/${area}/${crypto.randomUUID()}-${safeFileName(fileName)}`;
}

function publicUrlForKey(key: string) {
  const baseUrl = env("STUDY_ATLAS_S3_PUBLIC_BASE_URL");

  if (!baseUrl) {
    return null;
  }

  return `${baseUrl.replace(/\/$/, "")}/${key}`;
}

export function getStorageMode(userId?: string) {
  if (userId) {
    return getUserStoragePreference(userId);
  }

  if (isGoogleDriveStorageEnabled()) {
    return "google-drive";
  }

  return isS3StorageEnabled() ? "s3" : "local";
}

async function storeInDrive(input: {
  driveClient: ReturnType<typeof google.drive>;
  folderId: string;
  fileName: string;
  bytes: Buffer;
  contentType?: string | null;
}): Promise<StoredObject> {
  const response = await input.driveClient.files.create({
    requestBody: {
      name: input.fileName,
      parents: [input.folderId],
    },
    media: {
      mimeType: input.contentType || "application/octet-stream",
      body: Readable.from(input.bytes),
    },
    fields: "id, webViewLink",
  });
  const fileId = response.data.id;

  if (!fileId) {
    throw new Error("Google Drive did not return a file ID.");
  }

  return {
    reference: `gdrive://${fileId}`,
    key: fileId,
    url: response.data.webViewLink ?? `https://drive.google.com/file/d/${fileId}/view`,
    storage: "google-drive",
  };
}

export async function storeObject(input: {
  userId?: string;
  area: StorageArea;
  fileName: string;
  bytes: Buffer | Uint8Array;
  contentType?: string | null;
}): Promise<StoredObject> {
  const bytes = Buffer.from(input.bytes);

  if (input.userId && getUserStoragePreference(input.userId) === "google-drive") {
    const connection = userDrive(input.userId);
    return storeInDrive({
      driveClient: connection.drive,
      folderId: connection.folderId,
      fileName: input.fileName,
      bytes,
      contentType: input.contentType,
    });
  }

  if (!input.userId && isGoogleDriveStorageEnabled()) {
    return storeInDrive({
      driveClient: drive(),
      folderId: env("GOOGLE_DRIVE_FOLDER_ID"),
      fileName: input.fileName,
      bytes,
      contentType: input.contentType,
    });
  }

  if (!input.userId && isS3StorageEnabled()) {
    const key = objectKey(input.area, input.fileName);

    await s3().send(
      new PutObjectCommand({
        Bucket: env("STUDY_ATLAS_S3_BUCKET"),
        Key: key,
        Body: bytes,
        ContentType: input.contentType || "application/octet-stream",
      }),
    );

    return {
      reference: `s3://${env("STUDY_ATLAS_S3_BUCKET")}/${key}`,
      key,
      url: publicUrlForKey(key),
      storage: "s3",
    };
  }

  const directory = localDirectoryForArea(input.area);
  await mkdir(directory, { recursive: true });
  const localName = `${crypto.randomUUID()}-${safeFileName(input.fileName) || `file${extensionForFileName(input.fileName)}`}`;
  const filePath = path.join(/* turbopackIgnore: true */ directory, localName);
  await writeFile(filePath, bytes);

  return {
    reference: filePath,
    key: localName,
    url: null,
    storage: "local",
  };
}

export async function deleteStoredObject(reference: string | null, userId?: string) {
  if (!reference) {
    return;
  }

  if (reference.startsWith("s3://")) {
    if (!isS3StorageEnabled()) {
      return;
    }

    const withoutScheme = reference.slice("s3://".length);
    const slashIndex = withoutScheme.indexOf("/");

    if (slashIndex === -1) {
      return;
    }

    await s3().send(
      new DeleteObjectCommand({
        Bucket: withoutScheme.slice(0, slashIndex),
        Key: withoutScheme.slice(slashIndex + 1),
      }),
    );
    return;
  }

  if (reference.startsWith("gdrive://")) {
    const fileId = reference.slice("gdrive://".length);

    if (!fileId) {
      return;
    }

    if (userId) {
      await userDrive(userId).drive.files.delete({ fileId });
      return;
    }

    if (isGoogleDriveStorageEnabled()) {
      await drive().files.delete({ fileId });
    }

    return;
  }

  await unlink(reference).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  });
}
