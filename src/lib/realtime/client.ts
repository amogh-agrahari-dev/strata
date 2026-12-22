"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, type BaseUserMeta, type Client, type JsonObject, type Room } from "@liveblocks/client";
import type { PresenceState, RealtimeEvent } from "./hub";

type StrataPresence = {
  clientId: string;
  boardId: string | null;
  cursor: { x: number; y: number } | null;
  selectedNodeIds: string[];
};

type StrataUserMeta = {
  id: string;
  info: {
    name?: string;
    email?: string;
    avatarColor?: string;
  };
};

type StrataRoom = Room<StrataPresence, JsonObject, BaseUserMeta, JsonObject>;

let liveblocksClient: Client | null = null;
let liveblocksEnabledPromise: Promise<boolean> | null = null;

function checkLiveblocksEnabled(): Promise<boolean> {
  if (!liveblocksEnabledPromise) {
    liveblocksEnabledPromise = fetch("/api/liveblocks-auth", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { enabled: false }))
      .then((json: { enabled?: boolean }) => Boolean(json?.enabled))
      .catch(() => false);
  }
  return liveblocksEnabledPromise;
}

function getLiveblocksClient(): Client {
  if (!liveblocksClient) {
    liveblocksClient = createClient({
      authEndpoint: async (room) => {
        const res = await fetch("/api/liveblocks-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room }),
        });
        if (!res.ok) {
          throw new Error(`Liveblocks auth failed (${res.status})`);
        }
        return res.json();
      },
      throttle: 50,
    });
  }
  return liveblocksClient;
}

function mapOtherToPresence(other: {
  id?: string;
  connectionId: number;
  info?: StrataUserMeta["info"];
  presence: Partial<StrataPresence>;
}): PresenceState {
  return {
    clientId: other.presence.clientId || `lb_${other.connectionId}`,
    userId: other.id ?? "",
    userName: other.info?.name || "Collaborator",
    avatarColor: other.info?.avatarColor || "#6366f1",
    boardId: other.presence.boardId ?? null,
    cursor: other.presence.cursor ?? null,
    selectedNodeIds: Array.isArray(other.presence.selectedNodeIds)
      ? other.presence.selectedNodeIds
      : [],
    lastSeen: Date.now(),
  };
}

export function useProjectRealtime(
  projectId: string | null,
  boardId: string | null,
  onEvent?: (event: RealtimeEvent) => void
) {
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<PresenceState[]>([]);
  const [mode, setMode] = useState<"detecting" | "liveblocks" | "sse">("detecting");
  const clientIdRef = useRef<string>("");
  const onEventRef = useRef(onEvent);
  const boardIdRef = useRef<string | null>(boardId);
  const lastCursorSentRef = useRef(0);
  const roomRef = useRef<StrataRoom | null>(null);

  if (!clientIdRef.current && typeof window !== "undefined") {
    clientIdRef.current = `cl_${Math.random().toString(36).slice(2, 11)}`;
  }

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    boardIdRef.current = boardId;
    if (roomRef.current) {
      roomRef.current.updatePresence({ boardId: boardId ?? null });
    }
  }, [boardId]);

  useEffect(() => {
    let cancelled = false;
    checkLiveblocksEnabled().then((enabled) => {
      if (!cancelled) setMode(enabled ? "liveblocks" : "sse");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Primary transport: Liveblocks WebSockets (zero DB hits for live cursors, Vercel-safe!)
  useEffect(() => {
    if (!projectId || mode !== "liveblocks") return;

    const client = getLiveblocksClient();
    const clientId = clientIdRef.current || `cl_${Date.now()}`;
    const roomId = `strata:project:${projectId}`;

    const { room, leave } = client.enterRoom<
      StrataPresence,
      JsonObject,
      JsonObject
    >(roomId, {
      initialPresence: {
        clientId,
        boardId: boardIdRef.current ?? null,
        cursor: null,
        selectedNodeIds: [],
      },
    });
    roomRef.current = room;

    const syncPresence = () => {
      const list: PresenceState[] = [];
      const self = room.getSelf();
      if (self) {
        list.push(
          mapOtherToPresence({
            id: self.id,
            connectionId: self.connectionId,
            info: self.info as StrataUserMeta["info"] | undefined,
            presence: self.presence,
          })
        );
      }
      for (const other of room.getOthers()) {
        list.push(
          mapOtherToPresence({
            id: other.id,
            connectionId: other.connectionId,
            info: other.info as StrataUserMeta["info"] | undefined,
            presence: other.presence,
          })
        );
      }
      setPresence(list);
    };

    const unsubStatus = room.subscribe("status", (status) => {
      setConnected(status === "connected");
      if (status === "connected") syncPresence();
    });

    const unsubOthers = room.subscribe("others", () => {
      syncPresence();
    });

    const unsubSelf = room.subscribe("my-presence", () => {
      syncPresence();
    });

    const unsubEvent = room.subscribe("event", ({ event }) => {
      if (event && typeof event === "object" && "type" in event) {
        onEventRef.current?.(event as unknown as RealtimeEvent);
      }
    });

    return () => {
      unsubStatus();
      unsubOthers();
      unsubSelf();
      unsubEvent();
      roomRef.current = null;
      leave();
      setConnected(false);
      setPresence([]);
    };
  }, [projectId, mode]);

  // Fallback transport: Built-in SSE hub (used when LIVEBLOCKS_SECRET_KEY is unset)
  useEffect(() => {
    if (!projectId || mode !== "sse") return;

    const clientId = clientIdRef.current || `cl_${Date.now()}`;
    const source = new EventSource(
      `/api/projects/${projectId}/events?clientId=${encodeURIComponent(clientId)}`
    );

    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);

    source.onmessage = (msg) => {
      try {
        const evt = JSON.parse(msg.data) as RealtimeEvent;
        if (evt.type === "connected" || evt.type === "presence_sync") {
          const p = (evt.payload as { presence?: PresenceState[] })?.presence;
          if (Array.isArray(p)) setPresence(p);
        } else if (evt.type === "cursor_move") {
          const all = (evt.payload as { all?: PresenceState[] })?.all;
          if (Array.isArray(all)) setPresence(all);
        }
        onEventRef.current?.(evt);
      } catch {
        // Ignore malformed event
      }
    };

    return () => {
      source.close();
      setConnected(false);
    };
  }, [projectId, mode]);

  const sendPresence = useCallback(
    (payload: { cursor?: { x: number; y: number } | null; selectedNodeIds?: string[] }) => {
      if (!projectId) return;
      const now = Date.now();

      if (mode === "liveblocks" && roomRef.current) {
        // WebSocket presence: smooth ~16Hz with zero Postgres queries
        if (payload.cursor && !payload.selectedNodeIds && now - lastCursorSentRef.current < 60) {
          return;
        }
        lastCursorSentRef.current = now;
        const patch: Partial<StrataPresence> = {
          clientId: clientIdRef.current,
          boardId,
        };
        if ("cursor" in payload) patch.cursor = payload.cursor ?? null;
        if ("selectedNodeIds" in payload) patch.selectedNodeIds = payload.selectedNodeIds ?? [];
        roomRef.current.updatePresence(patch);
        return;
      }

      if (mode === "sse") {
        // Throttle pure cursor moves to ~5Hz so remote DB auth isn't flooded
        if (payload.cursor && !payload.selectedNodeIds && now - lastCursorSentRef.current < 200) {
          return;
        }
        lastCursorSentRef.current = now;

        fetch(`/api/projects/${projectId}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: clientIdRef.current,
            boardId,
            cursor: payload.cursor ?? null,
            selectedNodeIds: payload.selectedNodeIds ?? [],
          }),
        }).catch(() => {});
      }
    },
    [projectId, boardId, mode]
  );

  const otherPresence = presence.filter((p) => p.clientId !== clientIdRef.current);

  return {
    connected,
    clientId: clientIdRef.current,
    presence,
    otherPresence,
    sendPresence,
  };
}
