import { NextResponse } from "next/server";
import { getActiveWorkspaceId, requireUser } from "@/lib/auth/session";
import { requireProjectAccess, requireWorkspaceAccess } from "@/lib/auth/permissions";
import { calculateWorkload } from "@/lib/domain/workload";
import { apiError } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const horizon = url.searchParams.get("horizon") === "monthly" ? "monthly" : "weekly";

    let workspaceId = url.searchParams.get("workspaceId");
    if (projectId) {
      const { project } = await requireProjectAccess(user.id, projectId, "viewer");
      workspaceId = project.workspaceId;
    } else {
      workspaceId = workspaceId || (await getActiveWorkspaceId(user.id));
      if (!workspaceId) return NextResponse.json({ members: [], unassignedTasks: [], summary: null });
      await requireWorkspaceAccess(user.id, workspaceId, "viewer");
    }

    const result = await calculateWorkload({ workspaceId, projectId, horizon });
    return NextResponse.json(result);
  } catch (err) {
    return apiError(err);
  }
}
