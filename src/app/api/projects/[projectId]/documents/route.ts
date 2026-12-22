import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { broadcastProject } from "@/lib/realtime/hub";
import { getActiveStorageProvider } from "@/lib/storage";
import { sanitizeDocHtml } from "@/lib/sanitize";
import { logActivity } from "@/lib/domain/activity";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const [docsRaw, attachments, usersList] = await Promise.all([
      db
        .select()
        .from(schema.documents)
        .where(eq(schema.documents.projectId, projectId))
        .orderBy(desc(schema.documents.updatedAt)),
      db
        .select()
        .from(schema.attachments)
        .where(eq(schema.attachments.projectId, projectId))
        .orderBy(desc(schema.attachments.createdAt)),
      db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          avatarColor: schema.users.avatarColor,
        })
        .from(schema.users),
    ]);

    const userMap = new Map(usersList.map((u) => [u.id, u]));

    const documents = docsRaw.map((d) => ({
      ...d,
      storageProvider: d.storageKey?.startsWith("appwrite:")
        ? "appwrite"
        : d.storageKey
          ? "local"
          : null,
      authorName: d.uploadedById ? (userMap.get(d.uploadedById)?.name ?? null) : null,
      authorColor: d.uploadedById ? (userMap.get(d.uploadedById)?.avatarColor ?? null) : null,
      updatedByName: d.updatedById ? (userMap.get(d.updatedById)?.name ?? null) : null,
    }));

    return NextResponse.json({
      documents,
      attachments,
      storageProvider: getActiveStorageProvider(),
    });
  } catch (err) {
    return apiError(err);
  }
}

const createDocSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  content: z.string().max(250_000).optional(),
  parentDocumentId: z.string().nullable().optional(),
  icon: z.string().max(40).optional(),
  status: z.enum(["draft", "in_review", "published"]).optional(),
  fileUrl: z.string().max(1000).nullable().optional(),
  category: z.enum(["file", "link", "spec"]).default("spec"),
  linkedEntityType: z.string().nullable().optional(),
  linkedEntityId: z.string().nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = createDocSchema.parse(await req.json());
    const db = await getDb();

    const safeContent = body.content ? sanitizeDocHtml(body.content) : "";

    const [document] = await db
      .insert(schema.documents)
      .values({
        id: `doc_${nanoid(10)}`,
        projectId,
        parentDocumentId: body.parentDocumentId ?? null,
        name: body.name,
        description: body.description ?? "",
        content: safeContent,
        icon: body.icon ?? "file-text",
        status: body.status ?? "draft",
        fileUrl: body.fileUrl ?? null,
        category: body.category,
        linkedEntityType: body.linkedEntityType ?? null,
        linkedEntityId: body.linkedEntityId ?? null,
        uploadedById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: body.category === "spec" ? "created_doc_page" : "added_document",
      entityType: "document",
      entityId: document.id,
      entityTitle: document.name,
    });

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "document", documentId: document.id },
      timestamp: Date.now(),
    });

    return NextResponse.json(
      {
        document: {
          ...document,
          authorName: user.name,
          authorColor: user.avatarColor,
          updatedByName: user.name,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}
