import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser, setActiveWorkspaceCookie } from "@/lib/auth/session";
import { getUserWorkspaces } from "@/lib/domain/queries";
import { apiError } from "@/lib/api-utils";
import { slugify } from "@/lib/utils";

export async function GET() {
  try {
    const user = await requireUser();
    const workspaces = await getUserWorkspaces(user.id);
    return NextResponse.json({ workspaces });
  } catch (err) {
    return apiError(err);
  }
}

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
  isPersonal: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createWorkspaceSchema.parse(await req.json());
    const db = await getDb();

    const wsId = `ws_${nanoid(12)}`;
    const slug = `${slugify(body.name) || "workspace"}-${nanoid(5).toLowerCase()}`;

    await db.transaction(async (tx) => {
      await tx.insert(schema.workspaces).values({
        id: wsId,
        name: body.name,
        slug,
        description: body.description ?? "",
        isPersonal: body.isPersonal ?? false,
        ownerId: user.id,
      });
      await tx.insert(schema.workspaceMembers).values({
        id: `wm_${nanoid(12)}`,
        workspaceId: wsId,
        userId: user.id,
        role: "owner",
        weeklyCapacityHours: user.weeklyCapacityHours || 40,
      });
    });

    await setActiveWorkspaceCookie(wsId);
    const [ws] = await getUserWorkspaces(user.id).then((list) =>
      list.filter((w) => w.id === wsId)
    );
    return NextResponse.json({ workspace: ws }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}

const switchSchema = z.object({ workspaceId: z.string().min(1) });

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const { workspaceId } = switchSchema.parse(await req.json());
    const list = await getUserWorkspaces(user.id);
    if (!list.some((w) => w.id === workspaceId)) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }
    await setActiveWorkspaceCookie(workspaceId);
    return NextResponse.json({ ok: true, workspaceId });
  } catch (err) {
    return apiError(err);
  }
}
