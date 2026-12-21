import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const [documents, attachments] = await Promise.all([
      db
        .select()
        .from(schema.documents)
        .where(eq(schema.documents.projectId, projectId))
        .orderBy(desc(schema.documents.createdAt)),
      db
        .select()
        .from(schema.attachments)
        .where(eq(schema.attachments.projectId, projectId))
        .orderBy(desc(schema.attachments.createdAt)),
    ]);

    return NextResponse.json({ documents, attachments });
  } catch (err) {
    return apiError(err);
  }
}

const createDocSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().max(2000).optional(),
  fileUrl: z.string().max(1000).nullable().optional(),
  category: z.enum(["file", "link", "spec"]).default("link"),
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
    await requireProjectAccess(user.id, projectId, "member");
    const body = createDocSchema.parse(await req.json());
    const db = await getDb();

    const [document] = await db
      .insert(schema.documents)
      .values({
        id: `doc_${nanoid(10)}`,
        projectId,
        name: body.name,
        description: body.description ?? "",
        fileUrl: body.fileUrl ?? null,
        category: body.category,
        linkedEntityType: body.linkedEntityType ?? null,
        linkedEntityId: body.linkedEntityId ?? null,
        uploadedById: user.id,
      })
      .returning();

    broadcastProject(projectId, {
      type: "entity_updated",
      projectId,
      actorId: user.id,
      payload: { entityType: "document", documentId: document.id },
      timestamp: Date.now(),
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
