// Real-time collaboration hub backed by Server-Sent Events (SSE).
// Works seamlessly across multiple browser tabs, sessions, and users in real time.
// Can be swapped to Redis Pub/Sub or Liveblocks when scaling horizontally.

export interface PresenceState {
  clientId: string;
  userId: string;
  userName: string;
  avatarColor: string;
  boardId: string | null;
  cursor: { x: number; y: number } | null;
  selectedNodeIds: string[];
  lastSeen: number;
}

export type RealtimeEventType =
  | "connected"
  | "presence_sync"
  | "cursor_move"
  | "selection_change"
  | "canvas_updated"
  | "board_updated"
  | "entity_updated"
  | "comment_added"
  | "activity_added"
  | "notification_added";

export interface RealtimeEvent {
  type: RealtimeEventType;
  projectId: string;
  boardId?: string | null;
  actorId?: string;
  clientId?: string;
  version?: number;
  payload?: unknown;
  timestamp: number;
}

type Subscriber = {
  id: string;
  userId: string;
  send: (event: RealtimeEvent) => void;
};

interface ProjectChannel {
  subscribers: Map<string, Subscriber>;
  presence: Map<string, PresenceState>;
}

declare global {
  // eslint-disable-next-line no-var
  var __strataRealtimeChannels: Map<string, ProjectChannel> | undefined;
}

const channels: Map<string, ProjectChannel> =
  globalThis.__strataRealtimeChannels ?? new Map<string, ProjectChannel>();
globalThis.__strataRealtimeChannels = channels;

const PRESENCE_STALE_MS = 25_000;

function getChannel(projectId: string): ProjectChannel {
  let ch = channels.get(projectId);
  if (!ch) {
    ch = { subscribers: new Map(), presence: new Map() };
    channels.set(projectId, ch);
  }
  return ch;
}

function pruneStalePresence(ch: ProjectChannel) {
  const cutoff = Date.now() - PRESENCE_STALE_MS;
  for (const [key, p] of ch.presence.entries()) {
    if (p.lastSeen < cutoff) {
      ch.presence.delete(key);
    }
  }
}

export function subscribeProject(
  projectId: string,
  subscriber: Subscriber
): () => void {
  const ch = getChannel(projectId);
  ch.subscribers.set(subscriber.id, subscriber);
  pruneStalePresence(ch);

  subscriber.send({
    type: "connected",
    projectId,
    payload: { presence: Array.from(ch.presence.values()) },
    timestamp: Date.now(),
  });

  return () => {
    ch.subscribers.delete(subscriber.id);
    // Remove presence belonging to this subscriber if clientId matches
    ch.presence.delete(subscriber.id);
    broadcastProject(projectId, {
      type: "presence_sync",
      projectId,
      payload: { presence: Array.from(ch.presence.values()) },
      timestamp: Date.now(),
    });
  };
}

export function updatePresence(
  projectId: string,
  state: Omit<PresenceState, "lastSeen">
): PresenceState[] {
  const ch = getChannel(projectId);
  pruneStalePresence(ch);
  const fullState: PresenceState = { ...state, lastSeen: Date.now() };
  ch.presence.set(state.clientId, fullState);

  const list = Array.from(ch.presence.values());
  broadcastProject(projectId, {
    type: "cursor_move",
    projectId,
    boardId: state.boardId,
    actorId: state.userId,
    clientId: state.clientId,
    payload: { presence: fullState, all: list },
    timestamp: Date.now(),
  });
  return list;
}

export function getPresence(projectId: string): PresenceState[] {
  const ch = getChannel(projectId);
  pruneStalePresence(ch);
  return Array.from(ch.presence.values());
}

export function broadcastProject(projectId: string, event: RealtimeEvent): void {
  const ch = channels.get(projectId);
  if (!ch) return;
  for (const sub of ch.subscribers.values()) {
    try {
      sub.send(event);
    } catch {
      ch.subscribers.delete(sub.id);
    }
  }
}
