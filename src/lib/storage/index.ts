import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(process.cwd(), ".data", "uploads");

const APPWRITE_PREFIX = "appwrite:";

export interface AppwriteConfig {
  endpoint: string;
  projectId: string;
  apiKey: string;
  bucketId: string;
}

export function getAppwriteConfig(): AppwriteConfig | null {
  const endpoint = process.env.APPWRITE_ENDPOINT?.trim().replace(/\/+$/, "");
  const projectId = process.env.APPWRITE_PROJECT_ID?.trim();
  const apiKey = process.env.APPWRITE_API_KEY?.trim();
  const bucketId = process.env.APPWRITE_BUCKET_ID?.trim();
  if (!endpoint || !projectId || !apiKey || !bucketId) return null;
  return { endpoint, projectId, apiKey, bucketId };
}

export function getActiveStorageProvider(): "appwrite" | "local" {
  return getAppwriteConfig() ? "appwrite" : "local";
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "file";
}

export async function saveUploadedFile(
  file: File,
  projectId: string
): Promise<{
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  provider: "appwrite" | "local";
}> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File exceeds the 20 MB upload limit");
  }

  const mimeType = file.type || "application/octet-stream";
  const appwrite = getAppwriteConfig();

  if (appwrite) {
    const fd = new FormData();
    fd.append("fileId", "unique()");
    const buffer = await file.arrayBuffer();
    const blob = new Blob([buffer], { type: mimeType });
    fd.append("file", blob, sanitizeFileName(file.name));

    const res = await fetch(
      `${appwrite.endpoint}/storage/buckets/${encodeURIComponent(appwrite.bucketId)}/files`,
      {
        method: "POST",
        headers: {
          "X-Appwrite-Project": appwrite.projectId,
          "X-Appwrite-Key": appwrite.apiKey,
        },
        body: fd,
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Appwrite upload failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as { $id: string; sizeOriginal?: number };
    return {
      storageKey: `${APPWRITE_PREFIX}${json.$id}`,
      fileName: file.name,
      mimeType,
      fileSize: json.sizeOriginal ?? buffer.byteLength,
      provider: "appwrite",
    };
  }

  // Fallback: local persistent disk storage
  const safeName = sanitizeFileName(file.name);
  const id = crypto.randomBytes(10).toString("hex");
  const safeProject = projectId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const storageKey = `${safeProject}/${id}_${safeName}`;
  const fullPath = path.join(UPLOAD_ROOT, storageKey);

  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(fullPath, buffer);

  return {
    storageKey,
    fileName: file.name,
    mimeType,
    fileSize: buffer.byteLength,
    provider: "local",
  };
}

export async function readStoredFile(storageKey: string): Promise<Buffer | null> {
  if (storageKey.startsWith(APPWRITE_PREFIX)) {
    const appwrite = getAppwriteConfig();
    if (!appwrite) return null;
    const fileId = storageKey.slice(APPWRITE_PREFIX.length);
    const res = await fetch(
      `${appwrite.endpoint}/storage/buckets/${encodeURIComponent(appwrite.bucketId)}/files/${encodeURIComponent(fileId)}/view`,
      {
        headers: {
          "X-Appwrite-Project": appwrite.projectId,
          "X-Appwrite-Key": appwrite.apiKey,
        },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  }

  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.resolve(UPLOAD_ROOT, normalized);
  if (!fullPath.startsWith(path.resolve(UPLOAD_ROOT))) return null;
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  if (storageKey.startsWith(APPWRITE_PREFIX)) {
    const appwrite = getAppwriteConfig();
    if (!appwrite) return;
    const fileId = storageKey.slice(APPWRITE_PREFIX.length);
    await fetch(
      `${appwrite.endpoint}/storage/buckets/${encodeURIComponent(appwrite.bucketId)}/files/${encodeURIComponent(fileId)}`,
      {
        method: "DELETE",
        headers: {
          "X-Appwrite-Project": appwrite.projectId,
          "X-Appwrite-Key": appwrite.apiKey,
        },
      }
    ).catch(() => {});
    return;
  }

  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.resolve(UPLOAD_ROOT, normalized);
  if (!fullPath.startsWith(path.resolve(UPLOAD_ROOT))) return;
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}
