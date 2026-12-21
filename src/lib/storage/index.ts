import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(process.cwd(), ".data", "uploads");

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
}> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File exceeds the 20 MB upload limit");
  }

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
    mimeType: file.type || "application/octet-stream",
    fileSize: buffer.byteLength,
  };
}

export function readStoredFile(storageKey: string): Buffer | null {
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.resolve(UPLOAD_ROOT, normalized);
  if (!fullPath.startsWith(path.resolve(UPLOAD_ROOT))) return null;
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export function deleteStoredFile(storageKey: string): void {
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.resolve(UPLOAD_ROOT, normalized);
  if (!fullPath.startsWith(path.resolve(UPLOAD_ROOT))) return;
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}
