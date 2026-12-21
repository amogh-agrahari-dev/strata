import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { saveUploadedFile } from "@/lib/storage";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const formData = await req.formData();
    const file = formData.get("file");
    const projectId = String(formData.get("projectId") ?? "");
    const entityType = String(formData.get("entityType") ?? "document");
    const entityId = String(formData.get("entityId") ?? "");
    const description = String(formData.get("description") ?? "");

    if (!(file instanceof File) || !projectId) {
      return NextResponse.json({ error: "file and projectId are required" }, { status: 400 });
    }
    await requireProjectAccess(user.id, projectId, "member");

    const saved = await saveUploadedFile(file, projectId);
    const db = await getDb();
    const attachmentId = `att_${nanoid(12)}`;
    const fileUrl = `/api/files/${attachmentId}`;

    const [attachment] = await db
      .insert(schema.attachments)
      .values({
        id: attachmentId,
        projectId,
        entityType: (["goal", "task", "milestone", "document", "comment"].includes(entityType)
          ? entityType
          : "document") as typeof schema.attachments.$inferInsert.entityType,
        entityId: entityId || projectId,
        fileName: saved.fileName,
        fileUrl,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        storageKey: saved.storageKey,
        uploadedById: user.id,
      })
      .returning();

    let document = null;
    if (entityType === "document" && !entityId) {
      const [doc] = await db
        .insert(schema.documents)
        .values({
          id: `doc_${nanoid(10)}`,
          projectId,
          name: saved.fileName,
          description,
          fileUrl,
          mimeType: saved.mimeType,
          fileSize: saved.fileSize,
          storageKey: saved.storageKey,
          category: "file",
          uploadedById: user.id,
        })
        .returning();
      document = doc;
    }

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "attachment", attachmentId },
      timestamp: Date.now(),
    });

    return NextResponse.json({ attachment, document }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
