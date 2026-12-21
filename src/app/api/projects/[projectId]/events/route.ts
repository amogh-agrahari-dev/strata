import { nanoid } from "nanoid";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { subscribeProject } from "@/lib/realtime/hub";
import { apiError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireUser();
    const { projectId } = await context.params;
    await requireProjectAccess(user.id, projectId, "viewer");

    const url = new URL(req.url);
    const clientId = url.searchParams.get("clientId") || `cl_${nanoid(10)}`;
    const encoder = new TextEncoder();

    let unsubscribe: (() => void) | null = null;
    let keepAlive: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const send = (payload: unknown) => {
          try {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
            );
          } catch {
            // Stream closed
          }
        };

        unsubscribe = subscribeProject(projectId, {
          id: clientId,
          userId: user.id,
          send,
        });

        keepAlive = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          } catch {
            if (keepAlive) clearInterval(keepAlive);
          }
        }, 15_000);
      },
      cancel() {
        if (keepAlive) clearInterval(keepAlive);
        if (unsubscribe) unsubscribe();
      },
    });

    req.signal.addEventListener("abort", () => {
      if (keepAlive) clearInterval(keepAlive);
      if (unsubscribe) unsubscribe();
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
