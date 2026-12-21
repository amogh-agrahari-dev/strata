import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession, setActiveWorkspaceCookie } from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";
import { AVATAR_COLORS, slugify } from "@/lib/utils";
import { seedSampleProject } from "@/lib/domain/seed-demo";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(128),
  workspaceName: z.string().trim().min(2).max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  includeSampleProject: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = registerSchema.parse(await req.json());
    const email = body.email.toLowerCase();
    const db = await getDb();

    const [existing] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = `usr_${nanoid(12)}`;
    const wsId = `ws_${nanoid(12)}`;
    const passwordHash = await hashPassword(body.password);
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const wsName = body.workspaceName?.trim() || `${body.name.split(" ")[0]}'s Workspace`;
    const slug = `${slugify(wsName) || "workspace"}-${nanoid(5).toLowerCase()}`;

    await db.transaction(async (tx) => {
      await tx.insert(schema.users).values({
        id: userId,
        name: body.name,
        email,
        passwordHash,
        avatarColor,
        jobTitle: body.jobTitle?.trim() || "Product Lead",
        weeklyCapacityHours: 40,
      });

      await tx.insert(schema.workspaces).values({
        id: wsId,
        name: wsName,
        slug,
        description: "Personal planning and project execution workspace.",
        isPersonal: true,
        ownerId: userId,
      });

      await tx.insert(schema.workspaceMembers).values({
        id: `wm_${nanoid(12)}`,
        workspaceId: wsId,
        userId,
        role: "owner",
        weeklyCapacityHours: 40,
      });

      await tx.insert(schema.notificationPreferences).values({
        id: `np_${nanoid(12)}`,
        userId,
      });
    });

    if (body.includeSampleProject) {
      await seedSampleProject(wsId, userId);
    }

    await createSession(userId);
    await setActiveWorkspaceCookie(wsId);

    return NextResponse.json({
      user: {
        id: userId,
        name: body.name,
        email,
        avatarColor,
        jobTitle: body.jobTitle?.trim() || "Product Lead",
      },
      workspaceId: wsId,
    });
  } catch (err) {
    return apiError(err);
  }
}
