import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { readStoredFile } from "@/lib/storage";
import { apiError } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const user = await requireUser();
    const { fileId } = await context.params;
    const db = await getDb();

    const [att] = await db
      .select()
      .from(schema.attachments)
      .where(eq(schema.attachments.id, fileId))
      .limit(1);

    if (!att) return NextResponse.json({ error: "File not found" }, { status: 404 });
    await requireProjectAccess(user.id, att.projectId, "viewer");

    const data = await readStoredFile(att.storageKey);
    if (!data) return NextResponse.json({ error: "Stored file missing" }, { status: 404 });

    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": att.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${encodeURIComponent(att.fileName)}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
