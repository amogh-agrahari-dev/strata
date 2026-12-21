import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getSessionUser, requireUser } from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({ user });
}

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  weeklyCapacityHours: z.number().min(1).max(120).optional(),
  avatarColor: z.string().trim().min(4).max(20).optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = updateProfileSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(schema.users)
      .set({
        ...(body.name ? { name: body.name } : {}),
        ...(body.jobTitle !== undefined ? { jobTitle: body.jobTitle } : {}),
        ...(body.weeklyCapacityHours !== undefined
          ? { weeklyCapacityHours: body.weeklyCapacityHours }
          : {}),
        ...(body.avatarColor ? { avatarColor: body.avatarColor } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, user.id))
      .returning({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
        jobTitle: schema.users.jobTitle,
        weeklyCapacityHours: schema.users.weeklyCapacityHours,
      });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return apiError(err);
  }
}
