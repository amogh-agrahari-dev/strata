"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { PresenceState, RealtimeEvent } from "@/lib/realtime/hub";
import { useProjectRealtime } from "@/lib/realtime/client";

export interface ProjectMember {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  jobTitle: string;
  role: string;
  weeklyCapacityHours: number;
}

export interface ProjectBoard {
  id: string;
  projectId: string;
  name: string;
  description: string;
  icon: string;
  isDefault: boolean;
  viewportX: number;
  viewportY: number;
  viewportZoom: number;
  sortOrder: number;
  version: number;
}

export interface ProjectGoal {
  id: string;
  projectId: string;
  parentGoalId: string | null;
  title: string;
  description: string;
  status: "not_started" | "in_progress" | "at_risk" | "blocked" | "completed";
  priority: "low" | "medium" | "high" | "urgent";
  ownerId: string | null;
  collaboratorIds: string[];
  startDate: string | null;
  dueDate: string | null;
  completionCriteria: string;
  required: boolean;
  progressMode: "auto" | "manual";
  manualProgress: number | null;
  computedProgress: number;
  isBlocked: boolean;
  blockedReason: string | null;
  sortOrder: number;
}

export interface GoalRelationship {
  id: string;
  projectId: string;
  sourceGoalId: string;
  targetGoalId: string;
  type:
    | "finish_to_start"
    | "start_to_start"
    | "finish_to_finish"
    | "start_to_finish"
    | "contributes_to"
    | "relates_to";
  mandatory: boolean;
  label: string | null;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  goalId: string | null;
  title: string;
  description: string;
  status: "backlog" | "todo" | "in_progress" | "in_review" | "completed";
  priority: "low" | "medium" | "high" | "urgent";
  assigneeId: string | null;
  collaboratorIds: string[];
  startDate: string | null;
  dueDate: string | null;
  estimatedHours: number | null;
  isBlocked: boolean;
  blockedReason: string | null;
  tags: string[];
  sortOrder: number;
}

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
}

export interface TaskDependency {
  id: string;
  projectId: string;
  predecessorTaskId: string;
  successorTaskId: string;
  type:
    | "finish_to_start"
    | "start_to_start"
    | "finish_to_finish"
    | "start_to_finish";
  mandatory: boolean;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  description: string;
  targetDate: string | null;
  status: "upcoming" | "in_progress" | "completed" | "missed";
  completionCriteria: string;
  ownerId: string | null;
  associatedGoalIds: string[];
  completedAt: string | null;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  name: string;
  description: string;
  fileUrl: string | null;
  mimeType: string | null;
  fileSize: number | null;
  category: "file" | "link" | "spec";
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  createdAt: string;
}

export interface EntityLocation {
  id: string;
  boardId: string;
  entityType: string | null;
  entityId: string | null;
}

export interface ProjectBundleData {
  project: {
    id: string;
    workspaceId: string;
    name: string;
    description: string;
    icon: string;
    coverColor: string;
    status: string;
    priority: string;
    visibility: string;
    category: string;
    tags: string[];
    ownerId: string;
    startDate: string | null;
    targetDate: string | null;
    completionRule: "all_required_children" | "weighted_average" | "manual";
    computedProgress: number;
  };
  myRole: string;
  members: ProjectMember[];
  boards: ProjectBoard[];
  goals: ProjectGoal[];
  goalRelationships: GoalRelationship[];
  tasks: ProjectTask[];
  checklists: TaskChecklistItem[];
  taskDependencies: TaskDependency[];
  milestones: ProjectMilestone[];
  documents: ProjectDocument[];
  entityLocations: EntityLocation[];
}

interface ProjectContextValue {
  data: ProjectBundleData;
  refresh: () => Promise<void>;
  connected: boolean;
  clientId: string;
  presence: PresenceState[];
  otherPresence: PresenceState[];
  sendPresence: (payload: {
    cursor?: { x: number; y: number } | null;
    selectedNodeIds?: string[];
  }) => void;
  activeBoardId: string | null;
  setActiveBoardId: (boardId: string | null) => void;
  registerCanvasListener: (cb: ((evt: RealtimeEvent) => void) | null) => void;
  canEdit: boolean;
  canManage: boolean;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({
  initialData,
  children,
}: {
  initialData: ProjectBundleData;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<ProjectBundleData>(initialData);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(
    initialData.boards.find((b) => b.isDefault)?.id ?? initialData.boards[0]?.id ?? null
  );
  const canvasListenerRef = React.useRef<((evt: RealtimeEvent) => void) | null>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/projects/${initialData.project.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const fresh = (await res.json()) as ProjectBundleData;
      setData(fresh);
    }
  }, [initialData.project.id]);

  const handleEvent = useCallback(
    (evt: RealtimeEvent) => {
      if (evt.type === "canvas_updated" || evt.type === "board_updated") {
        canvasListenerRef.current?.(evt);
        if (evt.type === "board_updated") {
          refresh();
        }
      } else if (evt.type === "entity_updated") {
        refresh();
        canvasListenerRef.current?.(evt);
      } else if (evt.type === "comment_added") {
        canvasListenerRef.current?.(evt);
      }
    },
    [refresh]
  );

  const { connected, clientId, presence, otherPresence, sendPresence } =
    useProjectRealtime(initialData.project.id, activeBoardId, handleEvent);

  const registerCanvasListener = useCallback(
    (cb: ((evt: RealtimeEvent) => void) | null) => {
      canvasListenerRef.current = cb;
    },
    []
  );

  const roleRank: Record<string, number> = {
    owner: 5,
    admin: 4,
    project_manager: 3,
    member: 2,
    viewer: 1,
  };
  const rank = roleRank[data.myRole] ?? 1;

  return (
    <ProjectContext.Provider
      value={{
        data,
        refresh,
        connected,
        clientId,
        presence,
        otherPresence,
        sendPresence,
        activeBoardId,
        setActiveBoardId,
        registerCanvasListener,
        canEdit: rank >= 2,
        canManage: rank >= 3,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used inside ProjectProvider");
  return ctx;
}
