import { NextResponse } from "next/server";
import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { requireWorkspaceAccess } from "@/lib/auth/permissions";
import { seedSampleProject } from "@/lib/domain/seed-demo";
import { apiError } from "@/lib/api-utils";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));
    const workspaceId =
      (typeof body?.workspaceId === "string" && body.workspaceId) ||
      (await getActiveWorkspaceId(user.id));

    if (!workspaceId) {
      return NextResponse.json({ error: "No active workspace found" }, { status: 400 });
    }
    await requireWorkspaceAccess(user.id, workspaceId, "member");
    const projectId = await seedSampleProject(workspaceId, user.id);
    return NextResponse.json({ projectId }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
