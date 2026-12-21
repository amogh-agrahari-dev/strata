import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    let [prefs] = await db
      .select()
      .from(schema.notificationPreferences)
      .where(eq(schema.notificationPreferences.userId, user.id))
      .limit(1);

    if (!prefs) {
      [prefs] = await db
        .insert(schema.notificationPreferences)
        .values({ id: `np_${nanoid(12)}`, userId: user.id })
        .returning();
    }
    return NextResponse.json({ preferences: prefs });
  } catch (err) {
    return apiError(err);
  }
}

const prefsSchema = z.object({
  emailInvites: z.boolean().optional(),
  inAppAssignments: z.boolean().optional(),
  inAppMentions: z.boolean().optional(),
  inAppGoalUpdates: z.boolean().optional(),
  inAppDeadlines: z.boolean().optional(),
  inAppComments: z.boolean().optional(),
  inAppMilestones: z.boolean().optional(),
  inAppUnblocked: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = prefsSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db
      .select({ id: schema.notificationPreferences.id })
      .from(schema.notificationPreferences)
      .where(eq(schema.notificationPreferences.userId, user.id))
      .limit(1);

    if (!existing) {
      const [created] = await db
        .insert(schema.notificationPreferences)
        .values({ id: `np_${nanoid(12)}`, userId: user.id, ...body })
        .returning();
      return NextResponse.json({ preferences: created });
    }

    const [updated] = await db
      .update(schema.notificationPreferences)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(schema.notificationPreferences.userId, user.id))
      .returning();

    return NextResponse.json({ preferences: updated });
  } catch (err) {
    return apiError(err);
  }
}
