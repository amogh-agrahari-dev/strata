"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PresenceState, RealtimeEvent } from "./hub";

export function useProjectRealtime(
  projectId: string | null,
  boardId: string | null,
  onEvent?: (event: RealtimeEvent) => void
) {
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<PresenceState[]>([]);
  const clientIdRef = useRef<string>("");
  const onEventRef = useRef(onEvent);
  const lastCursorSentRef = useRef(0);

  if (!clientIdRef.current && typeof window !== "undefined") {
    clientIdRef.current = `cl_${Math.random().toString(36).slice(2, 11)}`;
  }

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!projectId) return;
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
  }, [projectId]);

  const sendPresence = useCallback(
    (payload: { cursor?: { x: number; y: number } | null; selectedNodeIds?: string[] }) => {
      if (!projectId) return;
      const now = Date.now();
      // Throttle pure cursor moves to ~16Hz
      if (payload.cursor && !payload.selectedNodeIds && now - lastCursorSentRef.current < 60) {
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
    },
    [projectId, boardId]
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
