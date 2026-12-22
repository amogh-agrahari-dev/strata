import { NextResponse } from "next/server";
import { Liveblocks } from "@liveblocks/node";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { getLiveblocksRoomId, isLiveblocksEnabled } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

const ROLE_RANK: Record<string, number> = {
  owner: 5,
  admin: 4,
  project_manager: 3,
  member: 2,
  viewer: 1,
};

const authBodySchema = z.object({
  room: z.string().min(1),
});

let cachedClient: Liveblocks | null = null;
let cachedKey = "";

function getLiveblocksServer(): Liveblocks | null {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY?.trim();
  if (!secret) return null;
  if (!cachedClient || cachedKey !== secret) {
    cachedClient = new Liveblocks({ secret });
    cachedKey = secret;
  }
  return cachedClient;
}

export async function GET() {
  return NextResponse.json({
    enabled: isLiveblocksEnabled(),
  });
}

export async function POST(req: Request) {
  try {
    const liveblocks = getLiveblocksServer();
    if (!liveblocks) {
      return NextResponse.json(
        { error: "Liveblocks is not configured" },
        { status: 503 }
      );
    }

    const user = await requireUser();
    const { room } = authBodySchema.parse(await req.json());

    const prefix = "strata:project:";
    if (!room.startsWith(prefix)) {
      return NextResponse.json({ error: "Invalid room identifier" }, { status: 400 });
    }
    const projectId = room.slice(prefix.length).trim();
    if (!projectId) {
      return NextResponse.json({ error: "Project ID is required" }, { status: 400 });
    }

    const { role } = await requireProjectAccess(user.id, projectId, "viewer");
    const canEdit = (ROLE_RANK[role] ?? 1) >= 2;

    const session = liveblocks.prepareSession(user.id, {
      userInfo: {
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      },
    });

    const canonicalRoom = getLiveblocksRoomId(projectId);
    session.allow(canonicalRoom, canEdit ? ["*:write"] : ["*:read"]);

    const { body, status } = await session.authorize();
    return new Response(body, {
      status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return apiError(err);
  }
}
