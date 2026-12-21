import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { verifyPassword } from "@/lib/auth/password";
import {
  createSession,
  getActiveWorkspaceId,
  setActiveWorkspaceCookie,
} from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json());
    const email = body.email.toLowerCase();
    const db = await getDb();

    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await createSession(user.id);
    const activeWs = await getActiveWorkspaceId(user.id);
    if (activeWs) await setActiveWorkspaceCookie(activeWs);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
        jobTitle: user.jobTitle,
      },
      workspaceId: activeWs,
    });
  } catch (err) {
    return apiError(err);
  }
}
