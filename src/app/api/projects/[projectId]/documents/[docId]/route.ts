import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { sanitizeDocHtml } from "@/lib/sanitize";
import { deleteStoredFile } from "@/lib/storage";
import { logActivity } from "@/lib/domain/activity";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string; docId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, docId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const [document] = await db
      .select()
      .from(schema.documents)
      .where(
        and(eq(schema.documents.id, docId), eq(schema.documents.projectId, projectId))
      )
      .limit(1);

    if (!document) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    return NextResponse.json({ document });
  } catch (err) {
    return apiError(err);
  }
}

const updateDocSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  content: z.string().max(250_000).optional(),
  status: z.enum(["draft", "in_review", "published"]).optional(),
  icon: z.string().max(40).optional(),
  parentDocumentId: z.string().nullable().optional(),
  linkedEntityType: z.string().nullable().optional(),
  linkedEntityId: z.string().nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; docId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, docId } = await context.params;
    await requireProjectAccess(user.id, projectId, "member");
    const body = updateDocSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(schema.documents)
      .where(
        and(eq(schema.documents.id, docId), eq(schema.documents.projectId, projectId))
      )
      .limit(1);

    if (!existing) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const [updated] = await db
      .update(schema.documents)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.content !== undefined ? { content: sanitizeDocHtml(body.content) } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.parentDocumentId !== undefined
          ? { parentDocumentId: body.parentDocumentId === docId ? null : body.parentDocumentId }
          : {}),
        ...(body.linkedEntityType !== undefined
          ? { linkedEntityType: body.linkedEntityType }
          : {}),
        ...(body.linkedEntityId !== undefined ? { linkedEntityId: body.linkedEntityId } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(schema.documents.id, docId))
      .returning();

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "document", documentId: docId },
      timestamp: Date.now(),
    });

    return NextResponse.json({
      document: {
        ...updated,
        updatedByName: user.name,
      },
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ projectId: string; docId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId, docId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(schema.documents)
      .where(
        and(eq(schema.documents.id, docId), eq(schema.documents.projectId, projectId))
      )
      .limit(1);

    if (!existing) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    // Re-parent any nested child pages so deleting a parent never orphans sub-docs
    await db
      .update(schema.documents)
      .set({ parentDocumentId: existing.parentDocumentId })
      .where(eq(schema.documents.parentDocumentId, docId));

    // Clean up cloud/local stored file if applicable
    if (existing.storageKey) {
      await deleteStoredFile(existing.storageKey);
    }

    await db.delete(schema.documents).where(eq(schema.documents.id, docId));

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "deleted_document",
      entityType: "document",
      entityId: docId,
      entityTitle: existing.name,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "document", documentId: docId, deleted: true },
      timestamp: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
