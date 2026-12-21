import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { updatePresence } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

const presenceSchema = z.object({
  clientId: z.string().min(1).max(80),
  boardId: z.string().nullable().optional(),
  cursor: z.object({ x: z.number(), y: z.number() }).nullable().optional(),
  selectedNodeIds: z.array(z.string()).max(200).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");
    const body = presenceSchema.parse(await req.json());

    const presence = updatePresence(projectId, {
      clientId: body.clientId,
      userId: user.id,
      userName: user.name,
      avatarColor: user.avatarColor,
      boardId: body.boardId ?? null,
      cursor: body.cursor ?? null,
      selectedNodeIds: body.selectedNodeIds ?? [],
    });

    return NextResponse.json({ presence });
  } catch (err) {
    return apiError(err);
  }
}
