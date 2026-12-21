import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { createNotification, logActivity } from "@/lib/domain/activity";
import { extractMentions } from "@/lib/utils";
import { broadcastProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const db = await getDb();

    const url = new URL(req.url);
    const entityType = url.searchParams.get("entityType");
    const entityId = url.searchParams.get("entityId");

    const threadsQuery =
      entityType && entityId
        ? db
            .select()
            .from(schema.commentThreads)
            .where(
              and(
                eq(schema.commentThreads.projectId, projectId),
                eq(
                  schema.commentThreads.entityType,
                  entityType as typeof schema.commentThreads.$inferInsert.entityType
                ),
                eq(schema.commentThreads.entityId, entityId)
              )
            )
        : db
            .select()
            .from(schema.commentThreads)
            .where(eq(schema.commentThreads.projectId, projectId));

    const [threads, rows] = await Promise.all([
      threadsQuery,
      db
        .select({
          id: schema.comments.id,
          threadId: schema.comments.threadId,
          authorId: schema.comments.authorId,
          parentCommentId: schema.comments.parentCommentId,
          content: schema.comments.content,
          mentionedUserIds: schema.comments.mentionedUserIds,
          createdAt: schema.comments.createdAt,
          authorName: schema.users.name,
          authorColor: schema.users.avatarColor,
          authorEmail: schema.users.email,
        })
        .from(schema.comments)
        .innerJoin(schema.users, eq(schema.comments.authorId, schema.users.id))
        .where(eq(schema.comments.projectId, projectId))
        .orderBy(asc(schema.comments.createdAt)),
    ]);

    const result = threads.map((t) => ({
      ...t,
      comments: rows.filter((c) => c.threadId === t.id),
    }));

    return NextResponse.json({ threads: result });
  } catch (err) {
    return apiError(err);
  }
}

const createCommentSchema = z.object({
  entityType: z.enum(["goal", "task", "canvas_node", "milestone", "document"]),
  entityId: z.string().min(1),
  threadId: z.string().optional(),
  parentCommentId: z.string().nullable().optional(),
  content: z.string().trim().min(1).max(3000),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    const { project } = await requireProjectAccess(user.id, projectId, "member");
    const body = createCommentSchema.parse(await req.json());
    const db = await getDb();

    let threadId = body.threadId;
    if (!threadId) {
      const [existing] = await db
        .select()
        .from(schema.commentThreads)
        .where(
          and(
            eq(schema.commentThreads.projectId, projectId),
            eq(schema.commentThreads.entityType, body.entityType),
            eq(schema.commentThreads.entityId, body.entityId),
            eq(schema.commentThreads.resolved, false)
          )
        )
        .limit(1);

      if (existing) {
        threadId = existing.id;
      } else {
        threadId = `thr_${nanoid(10)}`;
        await db.insert(schema.commentThreads).values({
          id: threadId,
          projectId,
          entityType: body.entityType,
          entityId: body.entityId,
          resolved: false,
        });
      }
    }

    // Resolve @mentions against workspace members
    const mentionTokens = extractMentions(body.content);
    const wsUsers = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
      })
      .from(schema.workspaceMembers)
      .innerJoin(schema.users, eq(schema.workspaceMembers.userId, schema.users.id))
      .where(eq(schema.workspaceMembers.workspaceId, project.workspaceId));

    const mentionedUserIds: string[] = [];
    for (const token of mentionTokens) {
      const match = wsUsers.find(
        (u) =>
          u.name.toLowerCase().split(" ")[0] === token ||
          u.name.toLowerCase().replace(/\s+/g, ".") === token ||
          u.email.toLowerCase().split("@")[0] === token
      );
      if (match && !mentionedUserIds.includes(match.id)) {
        mentionedUserIds.push(match.id);
      }
    }

    const [comment] = await db
      .insert(schema.comments)
      .values({
        id: `cmt_${nanoid(10)}`,
        threadId,
        projectId,
        authorId: user.id,
        parentCommentId: body.parentCommentId ?? null,
        content: body.content,
        mentionedUserIds,
      })
      .returning();

    const linkUrl =
      body.entityType === "goal"
        ? `/projects/${projectId}/goals?goalId=${body.entityId}`
        : body.entityType === "task"
          ? `/projects/${projectId}/tasks?taskId=${body.entityId}`
          : `/projects/${projectId}/canvas`;

    for (const uid of mentionedUserIds) {
      await createNotification({
        userId: uid,
        workspaceId: project.workspaceId,
        projectId,
        type: "mention",
        title: `${user.name} mentioned you`,
        message: body.content.slice(0, 140),
        linkUrl,
        actorId: user.id,
      });
    }

    await logActivity({
      workspaceId: project.workspaceId,
      projectId,
      actorId: user.id,
      action: "posted_comment",
      entityType: body.entityType,
      entityId: body.entityId,
      entityTitle: body.content.slice(0, 60),
    });

    broadcastProject(projectId, {
      type: "comment_added",
      projectId,
      actorId: user.id,
      payload: {
        threadId,
        entityType: body.entityType,
        entityId: body.entityId,
        comment: {
          ...comment,
          authorName: user.name,
          authorColor: user.avatarColor,
          authorEmail: user.email,
        },
      },
      timestamp: Date.now(),
    });

    return NextResponse.json(
      {
        comment: {
          ...comment,
          authorName: user.name,
          authorColor: user.avatarColor,
          authorEmail: user.email,
        },
        threadId,
      },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}

const resolveSchema = z.object({
  threadId: z.string().min(1),
  resolved: z.boolean(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "member");
    const body = resolveSchema.parse(await req.json());
    const db = await getDb();

    const [thread] = await db
      .update(schema.commentThreads)
      .set({
        resolved: body.resolved,
        resolvedById: body.resolved ? user.id : null,
        resolvedAt: body.resolved ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.commentThreads.id, body.threadId),
          eq(schema.commentThreads.projectId, projectId)
        )
      )
      .returning();

    broadcastProject(projectId, {
      type: "comment_added",
      projectId,
      actorId: user.id,
      payload: { threadResolved: thread },
      timestamp: Date.now(),
    });

    return NextResponse.json({ thread });
  } catch (err) {
    return apiError(err);
  }
}
