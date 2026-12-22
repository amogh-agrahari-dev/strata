"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  MarkerType,
  useNodesState,
  useEdgesState,
  useReactFlow,
  SelectionMode,
  ConnectionMode,
  ConnectionLineType,
  type Connection,
  type Edge,
  type Node,
  type OnConnect,
  type NodeChangeset,
  type EdgeChangeset,
} from "@xyflow/react";
import {
  Target,
  CheckSquare,
  Flag,
  StickyNote,
  Scale,
  FileText,
  Square,
  Link2,
  Frame,
  Plus,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Grid,
  Map as MapIcon,
  History,
  PanelLeft,
  Check,
  Loader2,
  AlertCircle,
  MoreVertical,
  BoxSelect,
  ArrowRightLeft,
  Blocks,
  Sparkles,
} from "lucide-react";
import { nanoid } from "nanoid";
import { useProject } from "../project-context";
import { useCanvasStore } from "@/store/canvas-store";
import { useToast } from "@/components/ui/toast";
import { canvasNodeTypes, type CanvasNodeData } from "./canvas-nodes";
import { canvasEdgeTypes, type SemanticEdgeData } from "./canvas-edges";
import { EntityInspector } from "./entity-inspector";
import { SnapshotsPanel } from "./snapshots-panel";
import { ArchPalette } from "./arch-palette";
import {
  ARCH_COMPONENTS,
  type ArchComponentPreset,
  type ArchKind,
  type ArchTemplate,
} from "./arch-presets";
import { Button, Input, Modal } from "@/components/ui/primitives";
import { cn, FRAME_COLORS } from "@/lib/utils";

interface RawCanvasFrame {
  id: string;
  title: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  collapsed: boolean;
  zIndex: number;
}

interface RawCanvasNode {
  id: string;
  frameId: string | null;
  nodeType: string;
  entityType: string | null;
  entityId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  style: Record<string, unknown>;
  data: Record<string, unknown>;
}

interface RawCanvasEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceHandle: string | null;
  targetHandle: string | null;
  edgeType: "straight" | "bezier" | "smoothstep";
  lineStyle: "solid" | "dashed" | "dotted";
  arrowEnd: boolean;
  arrowStart: boolean;
  color: string;
  label: string | null;
  semanticType: string;
  dependencyType: string | null;
  mandatory: boolean;
  linkedRelId: string | null;
}

const TOOLBAR_ITEMS = [
  { type: "frame", label: "Frame", icon: Frame },
  { type: "goal", label: "Goal", icon: Target },
  { type: "task", label: "Task", icon: CheckSquare },
  { type: "milestone", label: "Milestone", icon: Flag },
  { type: "note", label: "Note", icon: StickyNote },
  { type: "decision", label: "Decision", icon: Scale },
  { type: "document", label: "Doc", icon: FileText },
  { type: "diagram", label: "Shape", icon: Square },
  { type: "resource", label: "Link", icon: Link2 },
] as const;

function CanvasWorkspaceInner() {
  const {
    data,
    refresh,
    clientId,
    otherPresence,
    sendPresence,
    activeBoardId,
    setActiveBoardId,
    registerCanvasListener,
    canEdit,
    canManage,
  } = useProject();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rf = useReactFlow();

  const {
    snapToGrid,
    setSnapToGrid,
    showMinimap,
    setShowMinimap,
    showSnapshotsPanel,
    setShowSnapshotsPanel,
    showBoardsPanel,
    setShowBoardsPanel,
    highlightedNodeId,
    setHighlightedNodeId,
    saveStatus,
    setSaveStatus,
    clipboard,
    setClipboard,
    pushHistory,
    undo,
    redo,
    resetHistory,
    past,
    future,
  } = useCanvasStore();

  const [nodes, setNodes, onNodesChangeBase] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChangeBase] = useEdgesState<Edge>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [archPaletteOpen, setArchPaletteOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    nodeId?: string;
  } | null>(null);
  const [newBoardModal, setNewBoardModal] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [boardMenuId, setBoardMenuId] = useState<string | null>(null);
  const [renameBoard, setRenameBoard] = useState<{ id: string; name: string } | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const isHydratingRef = useRef(false);
  const loadedBoardIdRef = useRef<string | null>(null);
  const nodesRef = useRef<Node[]>([]);
  const edgesRef = useRef<Edge[]>([]);
  const lastCenteredNodeRef = useRef<string | null>(null);
  const lastSearchKeyRef = useRef<string>("");
  const loadSeqRef = useRef(0);
  const qNodeRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  nodesRef.current = nodes;
  edgesRef.current = edges;
  const quickSpawnRef = useRef<
    ((nodeId: string, dir: "right" | "bottom" | "left" | "top") => void) | null
  >(null);
  const invokeQuickSpawn = useCallback(
    (nodeId: string, dir: "right" | "bottom" | "left" | "top") => {
      quickSpawnRef.current?.(nodeId, dir);
    },
    []
  );

  const currentBoardId =
    activeBoardId && data.boards.some((b) => b.id === activeBoardId)
      ? activeBoardId
      : data.boards[0]?.id ?? null;

  // Apply URL query parameters ONLY when search params actually change (never hijack sidebar board switching!)
  const qBoard = searchParams.get("boardId");
  const qNode = searchParams.get("focusNodeId");
  qNodeRef.current = qNode;
  useEffect(() => {
    const key = `${qBoard ?? ""}|${qNode ?? ""}`;
    if (key === lastSearchKeyRef.current) return;
    lastSearchKeyRef.current = key;
    if (qBoard && data.boards.some((b) => b.id === qBoard)) {
      setActiveBoardId(qBoard);
    }
    if (qNode) {
      lastCenteredNodeRef.current = null;
      setHighlightedNodeId(qNode);
      setSelectedNodeId(qNode);
    }
  }, [qBoard, qNode, data.boards, setActiveBoardId, setHighlightedNodeId]);

  const toFlowEdge = useCallback((e: RawCanvasEdge): Edge => {
    return {
      id: e.id,
      source: e.sourceNodeId,
      target: e.targetNodeId,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
      type: "semantic",
      markerEnd: e.arrowEnd
        ? { type: MarkerType.ArrowClosed, color: e.color || "#64748b", width: 16, height: 16 }
        : undefined,
      markerStart: e.arrowStart
        ? { type: MarkerType.ArrowClosed, color: e.color || "#64748b", width: 16, height: 16 }
        : undefined,
      data: {
        edgeStyleType: e.edgeType,
        lineStyle: e.lineStyle,
        color: e.color,
        label: e.label ?? "",
        semanticType: e.semanticType,
        dependencyType: e.dependencyType,
        mandatory: e.mandatory,
        arrowEnd: e.arrowEnd,
        arrowStart: e.arrowStart,
        linkedRelId: e.linkedRelId,
      },
    };
  }, []);

  const toFlowNodes = useCallback(
    (frames: RawCanvasFrame[], rawNodes: RawCanvasNode[]): Node[] => {
      const frameNodes: Node[] = frames.map((f) => ({
        id: f.id,
        type: "frame",
        position: { x: f.x, y: f.y },
        width: f.width,
        height: f.collapsed ? 44 : f.height,
        style: { width: f.width, height: f.collapsed ? 44 : f.height },
        zIndex: f.zIndex ?? 0,
        data: {
          frameTitle: f.title,
          frameColor: f.color,
          collapsed: f.collapsed,
          originalHeight: f.height,
        },
      }));

      const itemNodes: Node[] = rawNodes.map((n) => ({
        id: n.id,
        type: n.nodeType,
        position: { x: n.x, y: n.y },
        width: n.width,
        height: n.height,
        style: { width: n.width, height: n.height },
        zIndex: n.zIndex ?? 10,
        data: {
          ...n.data,
          nodeType: n.nodeType,
          entityType: n.entityType,
          entityId: n.entityId,
          frameId: n.frameId,
        },
      }));

      return [...frameNodes, ...itemNodes];
    },
    []
  );

  const loadBoard = useCallback(
    async (boardId: string, preserveViewport = false) => {
      const seq = ++loadSeqRef.current;
      // Cancel any queued autosave from the previous board before loading
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      dirtyRef.current = false;
      setLoadingBoard(true);
      isHydratingRef.current = true;
      try {
        const res = await fetch(`/api/projects/${data.project.id}/boards/${boardId}/canvas`, {
          cache: "no-store",
        });
        if (!res.ok || seq !== loadSeqRef.current) return;
        const json = await res.json();
        if (seq !== loadSeqRef.current) return;
        const flowNodes = toFlowNodes(json.frames ?? [], json.nodes ?? []);
        const flowEdges = (json.edges ?? []).map((e: RawCanvasEdge) => toFlowEdge(e));
        nodesRef.current = flowNodes;
        edgesRef.current = flowEdges;
        loadedBoardIdRef.current = boardId;
        setNodes(flowNodes);
        setEdges(flowEdges);
        if (!preserveViewport && json.board) {
          setTimeout(() => {
            if (seq !== loadSeqRef.current) return;
            if (flowNodes.length > 0 && !qNodeRef.current) {
              rf.fitView({ padding: 0.16, duration: 0, maxZoom: 1 });
            } else {
              rf.setViewport(
                {
                  x: json.board.viewportX ?? 80,
                  y: json.board.viewportY ?? 40,
                  zoom: json.board.viewportZoom ?? 0.85,
                },
                { duration: 0 }
              );
            }
          }, 50);
        }
        resetHistory();
        setSaveStatus("saved");
      } finally {
        if (seq === loadSeqRef.current) {
          setLoadingBoard(false);
          setTimeout(() => {
            if (seq === loadSeqRef.current) {
              isHydratingRef.current = false;
            }
          }, 250);
        }
      }
    },
    [data.project.id, toFlowNodes, toFlowEdge, setNodes, setEdges, rf, resetHistory, setSaveStatus]
  );

  useEffect(() => {
    if (currentBoardId) {
      loadBoard(currentBoardId);
    }
  }, [currentBoardId, loadBoard]);

  // Smoothly focus/pan/zoom ONCE when jumped bidirectionally from Goals/Tasks
  useEffect(() => {
    if (!highlightedNodeId || nodes.length === 0) return;
    if (lastCenteredNodeRef.current === highlightedNodeId) return;
    const target = nodes.find((n) => n.id === highlightedNodeId);
    if (!target) return;
    lastCenteredNodeRef.current = highlightedNodeId;
    const cx = target.position.x + ((target.width ?? 280) / 2);
    const cy = target.position.y + ((target.height ?? 140) / 2);
    rf.setCenter(cx, cy, { zoom: 0.95, duration: 480 });
    const timer = setTimeout(() => setHighlightedNodeId(null), 3500);
    return () => clearTimeout(timer);
  }, [highlightedNodeId, nodes, rf, setHighlightedNodeId]);

  // Subscribe to real-time updates from other tabs/users!
  useEffect(() => {
    registerCanvasListener((evt) => {
      if (evt.clientId && evt.clientId === clientId) return;
      if (evt.type === "canvas_updated" && evt.boardId === currentBoardId) {
        if (!dirtyRef.current) {
          loadBoard(currentBoardId!, true);
        }
      }
    });
    return () => registerCanvasListener(null);
  }, [registerCanvasListener, clientId, currentBoardId, loadBoard]);

  // Transactional debounced autosave — ALWAYS reads latest refs and refuses to save an unloaded board!
  const persistCanvas = useCallback(
    async (explicitNodes?: Node[], explicitEdges?: Edge[]) => {
      if (
        !currentBoardId ||
        !canEdit ||
        isHydratingRef.current ||
        loadedBoardIdRef.current !== currentBoardId
      ) {
        return;
      }
      const nextNodes = explicitNodes ?? nodesRef.current;
      const nextEdges = explicitEdges ?? edgesRef.current;
      setSaveStatus("saving");
      try {
        const frames: RawCanvasFrame[] = nextNodes
          .filter((n) => n.type === "frame")
          .map((n) => {
            const d = n.data as Record<string, unknown>;
            return {
              id: n.id,
              title: String(d.frameTitle ?? "Section"),
              color: String(d.frameColor ?? "#6366f1"),
              x: n.position.x,
              y: n.position.y,
              width: n.measured?.width ?? n.width ?? 520,
              height: d.collapsed
                ? Number(d.originalHeight ?? 360)
                : (n.measured?.height ?? n.height ?? 360),
              collapsed: Boolean(d.collapsed),
              zIndex: 0,
            };
          });

        const itemNodes: RawCanvasNode[] = nextNodes
          .filter((n) => n.type !== "frame")
          .map((n) => {
            const d = (n.data ?? {}) as Record<string, unknown>;
            // Strip live hydrated refs so DB stores only clean stable IDs + non-entity config
            const {
              goal: _g,
              task: _t,
              milestone: _m,
              document: _doc,
              memberMap: _mm,
              subGoalCount: _sg,
              remoteSelectedBy: _rs,
              isHighlighted: _ih,
              onToggleCollapse: _otc,
              onQuickSpawn: _oqs,
              isConnectSource: _ics,
              isConnectMode: _icm,
              ...cleanData
            } = d;
            void _g;
            void _t;
            void _m;
            void _doc;
            void _mm;
            void _sg;
            void _rs;
            void _ih;
            void _otc;
            void _oqs;
            void _ics;
            void _icm;
            return {
              id: n.id,
              frameId: (d.frameId as string | null) ?? null,
              nodeType: n.type || "note",
              entityType: (d.entityType as string | null) ?? null,
              entityId: (d.entityId as string | null) ?? null,
              x: n.position.x,
              y: n.position.y,
              width: n.measured?.width ?? n.width ?? 280,
              height: n.measured?.height ?? n.height ?? 140,
              zIndex: 10,
              style: {},
              data: cleanData,
            };
          });

        const rawEdges: RawCanvasEdge[] = nextEdges.map((e) => {
          const ed = (e.data ?? {}) as SemanticEdgeData & { linkedRelId?: string | null };
          return {
            id: e.id,
            sourceNodeId: e.source,
            targetNodeId: e.target,
            sourceHandle: e.sourceHandle ?? null,
            targetHandle: e.targetHandle ?? null,
            edgeType: ed.edgeStyleType ?? "smoothstep",
            lineStyle: ed.lineStyle ?? "solid",
            arrowEnd: ed.arrowEnd !== false,
            arrowStart: Boolean(ed.arrowStart),
            color: ed.color ?? "#64748b",
            label: ed.label ?? "",
            semanticType: ed.semanticType ?? "depends_on",
            dependencyType: ed.dependencyType ?? null,
            mandatory: ed.mandatory !== false,
            linkedRelId: ed.linkedRelId ?? null,
          };
        });

        const vp = rf.getViewport();
        const res = await fetch(
          `/api/projects/${data.project.id}/boards/${currentBoardId}/canvas`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientId,
              viewport: vp,
              frames,
              nodes: itemNodes,
              edges: rawEdges,
            }),
          }
        );

        if (!res.ok) throw new Error("Save failed");
        dirtyRef.current = false;
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
        toast("Failed to autosave canvas changes", "error");
      }
    },
    [currentBoardId, canEdit, data.project.id, clientId, rf, setSaveStatus, toast]
  );

  const scheduleSave = useCallback(
    (_nextNodes?: Node[], _nextEdges?: Edge[]) => {
      void _nextNodes;
      void _nextEdges;
      if (
        !canEdit ||
        isHydratingRef.current ||
        loadedBoardIdRef.current !== currentBoardId
      ) {
        return;
      }
      dirtyRef.current = true;
      setSaveStatus("unsaved");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        persistCanvas();
      }, 650);
    },
    [canEdit, currentBoardId, persistCanvas, setSaveStatus]
  );

  // Hydrate live entity records into React Flow nodes (single source of truth!)
  const memberMap = useMemo(() => {
    const map: Record<string, (typeof data.members)[number]> = {};
    for (const m of data.members) map[m.userId] = m;
    return map;
  }, [data.members]);

  const remoteSelectionMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    for (const p of otherPresence) {
      if (p.boardId !== currentBoardId) continue;
      for (const nid of p.selectedNodeIds ?? []) {
        map.set(nid, { name: p.userName, color: p.avatarColor });
      }
    }
    return map;
  }, [otherPresence, currentBoardId]);

  const toggleFrameCollapse = useCallback(
    (frameId: string) => {
      setNodes((prev) => {
        const next = prev.map((n) => {
          if (n.id !== frameId) return n;
          const d = n.data as Record<string, unknown>;
          const collapsed = !Boolean(d.collapsed);
          const originalHeight = Number(d.originalHeight ?? n.height ?? 360);
          return {
            ...n,
            height: collapsed ? 44 : originalHeight,
            style: { ...n.style, height: collapsed ? 44 : originalHeight },
            data: { ...d, collapsed, originalHeight },
          };
        });
        scheduleSave(next, edges);
        return next;
      });
    },
    [setNodes, scheduleSave, edges]
  );

  const hydratedNodes = useMemo(() => {
    const goalMap = new Map(data.goals.map((g) => [g.id, g]));
    const taskMap = new Map(data.tasks.map((t) => [t.id, t]));
    const msMap = new Map(data.milestones.map((m) => [m.id, m]));
    const docMap = new Map(data.documents.map((d) => [d.id, d]));

    return nodes.map((n) => {
      const d = n.data as CanvasNodeData;
      const remoteSelectedBy = remoteSelectionMap.get(n.id) ?? null;
      const isHighlighted = highlightedNodeId === n.id;

      if (n.type === "frame") {
        return { ...n, data: { ...d, onToggleCollapse: toggleFrameCollapse } };
      }

      const hydrated: CanvasNodeData = {
        ...d,
        memberMap,
        remoteSelectedBy,
        isHighlighted,
        isConnectMode: connectMode,
        isConnectSource: connectSourceId === n.id,
        onQuickSpawn: canEdit ? invokeQuickSpawn : undefined,
      };
      if (n.type === "goal" && d.entityId) {
        hydrated.goal = goalMap.get(d.entityId);
        hydrated.subGoalCount = data.goals.filter((g) => g.parentGoalId === d.entityId).length;
      } else if (n.type === "task" && d.entityId) {
        hydrated.task = taskMap.get(d.entityId);
      } else if (n.type === "milestone" && d.entityId) {
        hydrated.milestone = msMap.get(d.entityId);
      } else if (n.type === "document" && d.entityId) {
        hydrated.document = docMap.get(d.entityId);
      }
      return { ...n, data: hydrated };
    });
  }, [
    nodes,
    data.goals,
    data.tasks,
    data.milestones,
    data.documents,
    memberMap,
    remoteSelectionMap,
    highlightedNodeId,
    toggleFrameCollapse,
    connectMode,
    connectSourceId,
    canEdit,
    invokeQuickSpawn,
  ]);

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<Node>) => {
      onNodesChangeBase(changes);
      const list = changes.toArray();
      // Only autosave on explicit user edits — NEVER on mount/auto-measure `dimensions`!
      const meaningful = list.some(
        (c) =>
          (c.type === "position" && c.dragging === false) ||
          (c.type === "dimensions" && c.resizing === false) ||
          c.type === "remove"
      );
      if (meaningful && canEdit && !isHydratingRef.current) {
        scheduleSave();
      }
    },
    [onNodesChangeBase, canEdit, scheduleSave]
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      onEdgesChangeBase(changes);
      if (changes.toArray().some((c) => c.type === "remove") && canEdit && !isHydratingRef.current) {
        scheduleSave();
      }
    },
    [onEdgesChangeBase, canEdit, scheduleSave]
  );

  // Connect two nodes — creates real DB goal/task dependencies with cycle prevention!
  const handleConnect: OnConnect = useCallback(
    async (connection: Connection) => {
      if (!canEdit || !connection.source || !connection.target) return;
      const srcNode = nodes.find((n) => n.id === connection.source);
      const tgtNode = nodes.find((n) => n.id === connection.target);
      if (!srcNode || !tgtNode) return;

      const srcD = srcNode.data as CanvasNodeData;
      const tgtD = tgtNode.data as CanvasNodeData;
      let semanticType = "depends_on";
      let label = "Depends on (FS)";
      let linkedRelId: string | null = null;
      let color = "#4f46e5";

      if (srcNode.type === "goal" && tgtNode.type === "goal" && srcD.entityId && tgtD.entityId) {
        const res = await fetch(`/api/projects/${data.project.id}/goal-relationships`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceGoalId: srcD.entityId,
            targetGoalId: tgtD.entityId,
            type: "finish_to_start",
            mandatory: true,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast(json.error || "Could not create goal dependency", "error");
          return;
        }
        linkedRelId = json.relationship?.id ?? null;
        await refresh();
      } else if (srcNode.type === "task" && tgtNode.type === "task" && srcD.entityId && tgtD.entityId) {
        const res = await fetch(`/api/projects/${data.project.id}/task-dependencies`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            predecessorTaskId: srcD.entityId,
            successorTaskId: tgtD.entityId,
            type: "finish_to_start",
            mandatory: true,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast(json.error || "Could not create task dependency", "error");
          return;
        }
        linkedRelId = json.dependency?.id ?? null;
        color = "#0ea5e9";
        await refresh();
      } else if (srcNode.type === "task" && tgtNode.type === "goal") {
        semanticType = "contributes_to";
        label = "Contributes to";
        color = "#64748b";
      } else if (tgtNode.type === "milestone") {
        semanticType = "marks_completion";
        label = "Marks completion";
        color = "#10b981";
      } else if (srcNode.type === "document" || srcNode.type === "resource") {
        semanticType = "resource_for";
        label = "Resource for";
        color = "#0ea5e9";
      } else if (
        srcNode.type === "diagram" ||
        tgtNode.type === "diagram" ||
        srcNode.type === "note" ||
        tgtNode.type === "note" ||
        srcNode.type === "decision" ||
        tgtNode.type === "decision"
      ) {
        semanticType = "flow";
        label = "HTTPS / Flow";
        color = "#4f46e5";
      }

      const isFlow = semanticType === "flow";
      pushHistory({ nodes, edges });
      const newEdge: Edge = {
        id: `edg_${nanoid(10)}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
        type: "semantic",
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
        data: {
          edgeStyleType: semanticType === "contributes_to" ? "bezier" : "smoothstep",
          lineStyle: semanticType === "contributes_to" ? "dashed" : "solid",
          color,
          label,
          semanticType,
          dependencyType: semanticType === "depends_on" ? "finish_to_start" : null,
          mandatory: semanticType === "depends_on",
          arrowEnd: true,
          arrowStart: false,
          animated: isFlow,
          linkedRelId,
        },
      };

      const nextEdges = [...edges, newEdge];
      setEdges(nextEdges);
      scheduleSave(nodes, nextEdges);
      if (isFlow) {
        setSelectedEdgeId(newEdge.id);
        setSelectedNodeId(null);
      }
    },
    [canEdit, nodes, edges, data.project.id, toast, refresh, pushHistory, setEdges, scheduleSave]
  );

  // Add a curated backend/system architecture component node
  const addArchComponent = useCallback(
    (preset: ArchComponentPreset, customPos?: { x: number; y: number }) => {
      if (!canEdit || !currentBoardId) return;
      const rect = containerRef.current?.getBoundingClientRect();
      const center =
        customPos ??
        rf.screenToFlowPosition({
          x: rect ? rect.left + rect.width / 2 : 500,
          y: rect ? rect.top + rect.height / 2 : 360,
        });
      const pos = {
        x: Math.round(center.x - preset.width / 2 + (Math.random() - 0.5) * 32),
        y: Math.round(center.y - preset.height / 2 + (Math.random() - 0.5) * 32),
      };
      pushHistory({ nodes, edges });
      const newNode: Node = {
        id: `nod_${nanoid(10)}`,
        type: "diagram",
        position: pos,
        width: preset.width,
        height: preset.height,
        style: { width: preset.width, height: preset.height },
        zIndex: 10,
        data: {
          nodeType: "diagram",
          archKind: preset.kind,
          shape: preset.shape,
          color: preset.color,
          title: preset.defaultTitle,
          subtitle: preset.subtitle,
        },
      };
      const nextNodes = [...nodes, newNode];
      setNodes(nextNodes);
      setSelectedNodeId(newNode.id);
      setSelectedEdgeId(null);
      scheduleSave(nextNodes, edges);
    },
    [canEdit, currentBoardId, rf, pushHistory, nodes, edges, setNodes, scheduleSave]
  );

  // Insert an entire pre-wired backend architecture blueprint
  const insertArchTemplate = useCallback(
    (tpl: ArchTemplate) => {
      if (!canEdit || !currentBoardId) return;
      const rect = containerRef.current?.getBoundingClientRect();
      const center = rf.screenToFlowPosition({
        x: rect ? rect.left + rect.width * 0.25 : 160,
        y: rect ? rect.top + rect.height * 0.3 : 160,
      });
      const offsetY = nodes.length > 0 ? 460 : 0;
      const built = tpl.build(
        Math.round(center.x),
        Math.round(center.y + offsetY)
      );
      pushHistory({ nodes, edges });
      const nextNodes = [
        ...built.nodes.filter((n) => n.type === "frame"),
        ...nodes,
        ...built.nodes.filter((n) => n.type !== "frame"),
      ];
      const nextEdges = [...edges, ...built.edges];
      setNodes(nextNodes);
      setEdges(nextEdges);
      scheduleSave(nextNodes, nextEdges);
      setTimeout(() => rf.fitView({ padding: 0.16, duration: 450 }), 80);
      toast(`Inserted "${tpl.name}" blueprint`, "success");
    },
    [canEdit, currentBoardId, rf, nodes, edges, pushHistory, setNodes, setEdges, scheduleSave, toast]
  );

  // FigJam-style quick-spawn a connected architecture component next to the selected shape
  const handleQuickSpawn = useCallback(
    (sourceNodeId: string, dir: "right" | "bottom" | "left" | "top") => {
      if (!canEdit) return;
      const src = nodes.find((n) => n.id === sourceNodeId);
      if (!src) return;
      const srcW = src.measured?.width ?? src.width ?? 196;
      const srcH = src.measured?.height ?? src.height ?? 92;
      const gap = 110;
      const preset = ARCH_COMPONENTS.find((c) => c.kind === "service") ?? ARCH_COMPONENTS[4];
      const pos =
        dir === "right"
          ? { x: src.position.x + srcW + gap, y: src.position.y }
          : dir === "left"
            ? { x: src.position.x - preset.width - gap, y: src.position.y }
            : dir === "bottom"
              ? { x: src.position.x, y: src.position.y + srcH + gap }
              : { x: src.position.x, y: src.position.y - preset.height - gap };
      const opposite: Record<typeof dir, string> = {
        right: "left",
        left: "right",
        bottom: "top",
        top: "bottom",
      };

      pushHistory({ nodes, edges });
      const newNode: Node = {
        id: `nod_${nanoid(10)}`,
        type: "diagram",
        position: pos,
        width: preset.width,
        height: preset.height,
        style: { width: preset.width, height: preset.height },
        zIndex: 10,
        data: {
          nodeType: "diagram",
          archKind: preset.kind,
          shape: preset.shape,
          color: preset.color,
          title: "Next Service",
          subtitle: "REST / gRPC",
        },
      };
      const newEdge: Edge = {
        id: `edg_${nanoid(10)}`,
        source: sourceNodeId,
        target: newNode.id,
        sourceHandle: dir,
        targetHandle: opposite[dir],
        type: "semantic",
        markerEnd: { type: MarkerType.ArrowClosed, color: "#4f46e5", width: 15, height: 15 },
        data: {
          edgeStyleType: "smoothstep",
          lineStyle: "solid",
          color: "#4f46e5",
          label: "HTTPS / Flow",
          semanticType: "flow",
          mandatory: false,
          arrowEnd: true,
          arrowStart: false,
          animated: true,
        },
      };
      const nextNodes = [...nodes, newNode];
      const nextEdges = [...edges, newEdge];
      setNodes(nextNodes);
      setEdges(nextEdges);
      setSelectedNodeId(newNode.id);
      setSelectedEdgeId(null);
      scheduleSave(nextNodes, nextEdges);
    },
    [canEdit, nodes, edges, pushHistory, setNodes, setEdges, scheduleSave]
  );

  quickSpawnRef.current = handleQuickSpawn;

  // BFS topological left-to-right auto-layout for messy architecture diagrams
  const autoLayoutFlow = useCallback(() => {
    const contentNodes = nodes.filter((n) => n.type !== "frame");
    if (contentNodes.length === 0) return;
    pushHistory({ nodes, edges });

    const adj = new Map<string, string[]>();
    const inDeg = new Map<string, number>();
    for (const n of contentNodes) inDeg.set(n.id, 0);
    for (const e of edges) {
      if (!inDeg.has(e.source) || !inDeg.has(e.target)) continue;
      adj.set(e.source, [...(adj.get(e.source) ?? []), e.target]);
      inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
    }

    const level = new Map<string, number>();
    const queue: string[] = [];
    for (const [id, deg] of inDeg.entries()) {
      if (deg === 0) {
        level.set(id, 0);
        queue.push(id);
      }
    }
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currLvl = level.get(curr) ?? 0;
      for (const nxt of adj.get(curr) ?? []) {
        if ((level.get(nxt) ?? -1) < currLvl + 1) {
          level.set(nxt, currLvl + 1);
        }
        inDeg.set(nxt, (inDeg.get(nxt) ?? 1) - 1);
        if ((inDeg.get(nxt) ?? 0) <= 0) queue.push(nxt);
      }
    }
    for (const n of contentNodes) {
      if (!level.has(n.id)) level.set(n.id, 0);
    }

    const byCol = new Map<number, Node[]>();
    for (const n of contentNodes) {
      const l = level.get(n.id) ?? 0;
      byCol.set(l, [...(byCol.get(l) ?? []), n]);
    }

    const colGap = 290;
    const rowGap = 155;
    const startX = 120;
    const startY = 120;
    const posMap = new Map<string, { x: number; y: number }>();

    for (const [col, colNodes] of byCol.entries()) {
      colNodes.forEach((n, idx) => {
        posMap.set(n.id, { x: startX + col * colGap, y: startY + idx * rowGap });
      });
    }

    const nextNodes = nodes.map((n) =>
      posMap.has(n.id) ? { ...n, position: posMap.get(n.id)! } : n
    );
    setNodes(nextNodes);
    scheduleSave(nextNodes, edges);
    setTimeout(() => rf.fitView({ padding: 0.16, duration: 400 }), 60);
    toast("Tidied flow layout left-to-right", "success");
  }, [nodes, edges, pushHistory, setNodes, scheduleSave, rf, toast]);

  // Add a block (creating real DB Goal / Task / Milestone when actionable!)
  const addBlock = useCallback(
    async (blockType: string, customPos?: { x: number; y: number }) => {
      if (!canEdit || !currentBoardId) return;
      const rect = containerRef.current?.getBoundingClientRect();
      const center = customPos ??
        rf.screenToFlowPosition({
          x: rect ? rect.left + rect.width / 2 : 500,
          y: rect ? rect.top + rect.height / 2 : 360,
        });

      const pos = {
        x: Math.round(center.x - 140 + (Math.random() - 0.5) * 40),
        y: Math.round(center.y - 70 + (Math.random() - 0.5) * 40),
      };

      pushHistory({ nodes, edges });

      if (blockType === "goal") {
        const res = await fetch(`/api/projects/${data.project.id}/goals`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "New Goal",
            boardId: currentBoardId,
            x: pos.x,
            y: pos.y,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast(json.error || "Failed to create goal", "error");
          return;
        }
        await refresh();
        const node: Node = {
          id: json.node.id,
          type: "goal",
          position: pos,
          width: 310,
          height: 150,
          style: { width: 310, height: 150 },
          zIndex: 10,
          data: { nodeType: "goal", entityType: "goal", entityId: json.goal.id },
        };
        setNodes((prev) => [...prev, node]);
        setSelectedNodeId(node.id);
        setSelectedEdgeId(null);
        toast("Goal created & linked to canvas", "success");
        return;
      }

      if (blockType === "task") {
        const res = await fetch(`/api/projects/${data.project.id}/tasks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "New Task",
            boardId: currentBoardId,
            x: pos.x,
            y: pos.y,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast(json.error || "Failed to create task", "error");
          return;
        }
        await refresh();
        const node: Node = {
          id: json.node.id,
          type: "task",
          position: pos,
          width: 290,
          height: 120,
          style: { width: 290, height: 120 },
          zIndex: 10,
          data: { nodeType: "task", entityType: "task", entityId: json.task.id },
        };
        setNodes((prev) => [...prev, node]);
        setSelectedNodeId(node.id);
        setSelectedEdgeId(null);
        toast("Task created & linked to canvas", "success");
        return;
      }

      if (blockType === "milestone") {
        const res = await fetch(`/api/projects/${data.project.id}/milestones`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "New Milestone",
            boardId: currentBoardId,
            x: pos.x,
            y: pos.y,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast(json.error || "Failed to create milestone", "error");
          return;
        }
        await refresh();
        const node: Node = {
          id: json.node.id,
          type: "milestone",
          position: pos,
          width: 290,
          height: 125,
          style: { width: 290, height: 125 },
          zIndex: 10,
          data: { nodeType: "milestone", entityType: "milestone", entityId: json.milestone.id },
        };
        setNodes((prev) => [...prev, node]);
        setSelectedNodeId(node.id);
        setSelectedEdgeId(null);
        return;
      }

      const defaults: Record<string, { w: number; h: number; data: Record<string, unknown> }> = {
        frame: {
          w: 480,
          h: 340,
          data: {
            frameTitle: "New Section",
            frameColor: FRAME_COLORS[Math.floor(Math.random() * FRAME_COLORS.length)],
            collapsed: false,
            originalHeight: 340,
          },
        },
        note: {
          w: 260,
          h: 120,
          data: { title: "Quick Note", content: "- Key takeaway", color: "#fef3c7" },
        },
        decision: {
          w: 290,
          h: 130,
          data: {
            title: "Architecture Decision",
            context: "Trade-offs to record",
            options: ["Option A", "Option B"],
            finalDecision: "",
            ownerName: "",
          },
        },
        document: {
          w: 250,
          h: 105,
          data: { title: "Specification Doc", content: "Attach or paste document URL", url: "" },
        },
        diagram: {
          w: 200,
          h: 100,
          data: { title: "Component", subtitle: "Service", shape: "rectangle", color: "#4f46e5" },
        },
        resource: {
          w: 250,
          h: 98,
          data: { title: "Reference Link", url: "https://", resourceType: "documentation" },
        },
      };

      const cfg = defaults[blockType] ?? defaults.note;
      const newNode: Node = {
        id: `${blockType === "frame" ? "frm" : "nod"}_${nanoid(10)}`,
        type: blockType,
        position: pos,
        width: cfg.w,
        height: cfg.h,
        style: { width: cfg.w, height: cfg.h },
        zIndex: blockType === "frame" ? 0 : 10,
        data: { ...cfg.data, nodeType: blockType },
      };

      const nextNodes = blockType === "frame" ? [newNode, ...nodes] : [...nodes, newNode];
      setNodes(nextNodes);
      setSelectedNodeId(newNode.id);
      setSelectedEdgeId(null);
      scheduleSave(nextNodes, edges);
    },
    [canEdit, currentBoardId, rf, pushHistory, nodes, edges, data.project.id, toast, refresh, setNodes, scheduleSave]
  );

  // Add nested sub-goal right from a Goal Block inspector and place connected on canvas!
  const handleAddSubGoalOnCanvas = useCallback(
    async (parentGoalId: string, title: string) => {
      if (!currentBoardId) return;
      const parentNode = nodes.find((n) => (n.data as CanvasNodeData).entityId === parentGoalId);
      const pos = parentNode
        ? { x: parentNode.position.x + 360, y: parentNode.position.y + 40 }
        : { x: 400, y: 200 };

      const res = await fetch(`/api/projects/${data.project.id}/goals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          parentGoalId,
          boardId: currentBoardId,
          x: pos.x,
          y: pos.y,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not create sub-goal", "error");
        return;
      }
      await refresh();
      const childNode: Node = {
        id: json.node.id,
        type: "goal",
        position: pos,
        width: 280,
        height: 140,
        style: { width: 280, height: 140 },
        zIndex: 10,
        data: { nodeType: "goal", entityType: "goal", entityId: json.goal.id },
      };
      const nextNodes = [...nodes, childNode];
      let nextEdges = edges;
      if (parentNode) {
        nextEdges = [
          ...edges,
          {
            id: `edg_${nanoid(10)}`,
            source: parentNode.id,
            target: childNode.id,
            type: "semantic",
            markerEnd: { type: MarkerType.ArrowClosed, color: "#6366f1", width: 14, height: 14 },
            data: {
              edgeStyleType: "bezier",
              lineStyle: "dashed",
              color: "#6366f1",
              label: "Sub-goal",
              semanticType: "relates_to",
              mandatory: false,
            },
          },
        ];
      }
      setNodes(nextNodes);
      setEdges(nextEdges);
      scheduleSave(nextNodes, nextEdges);
      toast(`Added nested sub-goal "${title}"`, "success");
    },
    [currentBoardId, nodes, edges, data.project.id, refresh, toast, setNodes, setEdges, scheduleSave]
  );

  const duplicateNode = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      pushHistory({ nodes, edges });
      const copy: Node = {
        ...target,
        id: `${target.type === "frame" ? "frm" : "nod"}_${nanoid(10)}`,
        position: { x: target.position.x + 36, y: target.position.y + 36 },
        selected: false,
      };
      const nextNodes = [...nodes, copy];
      setNodes(nextNodes);
      setSelectedNodeId(copy.id);
      scheduleSave(nextNodes, edges);
    },
    [nodes, edges, pushHistory, setNodes, scheduleSave]
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      pushHistory({ nodes, edges });
      const nextNodes = nodes.filter((n) => n.id !== nodeId);
      const nextEdges = edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
      setNodes(nextNodes);
      setEdges(nextEdges);
      setSelectedNodeId(null);
      scheduleSave(nextNodes, nextEdges);
    },
    [nodes, edges, pushHistory, setNodes, setEdges, scheduleSave]
  );

  const deleteEdge = useCallback(
    (edgeId: string) => {
      pushHistory({ nodes, edges });
      const nextEdges = edges.filter((e) => e.id !== edgeId);
      setEdges(nextEdges);
      setSelectedEdgeId(null);
      scheduleSave(nodes, nextEdges);
    },
    [nodes, edges, pushHistory, setEdges, scheduleSave]
  );

  const groupSelectionIntoFrame = useCallback(() => {
    const selected = nodes.filter((n) => n.selected && n.type !== "frame");
    if (selected.length === 0) return;
    pushHistory({ nodes, edges });
    const minX = Math.min(...selected.map((n) => n.position.x)) - 32;
    const minY = Math.min(...selected.map((n) => n.position.y)) - 52;
    const maxX = Math.max(...selected.map((n) => n.position.x + (n.measured?.width ?? n.width ?? 280))) + 32;
    const maxY = Math.max(...selected.map((n) => n.position.y + (n.measured?.height ?? n.height ?? 140))) + 32;

    const frameId = `frm_${nanoid(10)}`;
    const frameNode: Node = {
      id: frameId,
      type: "frame",
      position: { x: minX, y: minY },
      width: maxX - minX,
      height: maxY - minY,
      style: { width: maxX - minX, height: maxY - minY },
      zIndex: 0,
      data: {
        frameTitle: "Grouped Section",
        frameColor: "#6366f1",
        collapsed: false,
        originalHeight: maxY - minY,
      },
    };
    const nextNodes = [
      frameNode,
      ...nodes.map((n) =>
        selected.some((s) => s.id === n.id)
          ? { ...n, data: { ...n.data, frameId } }
          : n
      ),
    ];
    setNodes(nextNodes);
    scheduleSave(nextNodes, edges);
    setContextMenu(null);
    toast(`Grouped ${selected.length} blocks into a frame`, "success");
  }, [nodes, edges, pushHistory, setNodes, scheduleSave, toast]);

  const handleUpdateNodeLocal = useCallback(
    (nodeId: string, patch: Partial<CanvasNodeData>) => {
      setNodes((prev) => {
        const next = prev.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
        );
        scheduleSave(next, edges);
        return next;
      });
    },
    [setNodes, scheduleSave, edges]
  );

  const handleUpdateEdgeLocal = useCallback(
    (edgeId: string, patch: Partial<SemanticEdgeData>) => {
      setEdges((prev) => {
        const next = prev.map((e) => {
          if (e.id !== edgeId) return e;
          const merged = { ...(e.data as SemanticEdgeData), ...patch };
          const strokeColor = merged.color ?? "#64748b";
          return {
            ...e,
            markerEnd:
              merged.arrowEnd !== false
                ? {
                    type: MarkerType.ArrowClosed,
                    color: strokeColor,
                    width: 15,
                    height: 15,
                  }
                : undefined,
            markerStart: merged.arrowStart
              ? {
                  type: MarkerType.ArrowClosed,
                  color: strokeColor,
                  width: 15,
                  height: 15,
                }
              : undefined,
            data: merged,
          };
        });
        scheduleSave(nodes, next);
        return next;
      });
    },
    [setEdges, scheduleSave, nodes]
  );

  const hydratedEdges = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        data: {
          ...(e.data as SemanticEdgeData),
          onRenameLabel: canEdit
            ? (edgeId: string, label: string) => handleUpdateEdgeLocal(edgeId, { label })
            : undefined,
        },
      })),
    [edges, canEdit, handleUpdateEdgeLocal]
  );

  // Keyboard shortcuts: Undo/Redo, Copy/Paste, Duplicate, Delete
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!canEdit) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          const next = redo({ nodes, edges });
          if (next) {
            setNodes(next.nodes as Node[]);
            setEdges(next.edges as Edge[]);
            scheduleSave(next.nodes as Node[], next.edges as Edge[]);
          }
        } else {
          const prev = undo({ nodes, edges });
          if (prev) {
            setNodes(prev.nodes as Node[]);
            setEdges(prev.edges as Edge[]);
            scheduleSave(prev.nodes as Node[], prev.edges as Edge[]);
          }
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c") {
        const sel = nodes.filter((n) => n.selected);
        if (sel.length) setClipboard(sel);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") {
        if (clipboard.length) {
          pushHistory({ nodes, edges });
          const clones = (clipboard as Node[]).map((n) => ({
            ...n,
            id: `${n.type === "frame" ? "frm" : "nod"}_${nanoid(10)}`,
            position: { x: n.position.x + 40, y: n.position.y + 40 },
            selected: true,
          }));
          const nextNodes = [...nodes.map((n) => ({ ...n, selected: false })), ...clones];
          setNodes(nextNodes);
          scheduleSave(nextNodes, edges);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        if (selectedNodeId) {
          e.preventDefault();
          duplicateNode(selectedNodeId);
        }
      } else if (e.key.toLowerCase() === "c" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setConnectMode((prev) => !prev);
        setConnectSourceId(null);
      } else if (e.key === "Escape") {
        setConnectMode(false);
        setConnectSourceId(null);
        setArchPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canEdit,
    nodes,
    edges,
    clipboard,
    selectedNodeId,
    undo,
    redo,
    setNodes,
    setEdges,
    setClipboard,
    pushHistory,
    duplicateNode,
    scheduleSave,
  ]);

  // Board management actions
  async function createBoard(e: React.FormEvent) {
    e.preventDefault();
    if (!newBoardName.trim()) return;
    const res = await fetch(`/api/projects/${data.project.id}/boards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newBoardName.trim() }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not create board", "error");
      return;
    }
    setNewBoardName("");
    setNewBoardModal(false);
    await refresh();
    setActiveBoardId(json.board.id);
    toast(`Created board "${json.board.name}"`, "success");
  }

  async function duplicateBoard(boardId: string, name: string) {
    const res = await fetch(`/api/projects/${data.project.id}/boards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `${name} (Copy)`, duplicateFromBoardId: boardId }),
    });
    if (res.ok) {
      const json = await res.json();
      await refresh();
      setActiveBoardId(json.board.id);
      toast("Board duplicated", "success");
    }
    setBoardMenuId(null);
  }

  async function deleteBoard(boardId: string) {
    const res = await fetch(`/api/projects/${data.project.id}/boards/${boardId}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Cannot delete board", "error");
      return;
    }
    await refresh();
    setBoardMenuId(null);
    toast("Board deleted", "success");
  }

  async function submitRenameBoard(e: React.FormEvent) {
    e.preventDefault();
    if (!renameBoard || !renameBoard.name.trim()) return;
    await fetch(`/api/projects/${data.project.id}/boards/${renameBoard.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameBoard.name.trim() }),
    });
    setRenameBoard(null);
    await refresh();
  }

  const selectedNode = hydratedNodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;
  const boardCursors = otherPresence.filter(
    (p) => p.boardId === currentBoardId && p.cursor
  );

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-[var(--canvas-bg)]">
      {/* Multi-Board Navigation Sidebar */}
      {showBoardsPanel && (
        <aside className="hidden md:flex h-full w-56 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              Boards ({data.boards.length})
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => setNewBoardModal(true)}
                aria-label="New board"
                className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {data.boards.map((b) => (
              <div
                key={b.id}
                className={cn(
                  "group relative flex items-center justify-between rounded-md px-2.5 py-2 text-xs transition-colors",
                  b.id === currentBoardId
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (saveTimerRef.current) {
                      clearTimeout(saveTimerRef.current);
                      saveTimerRef.current = null;
                    }
                    if (dirtyRef.current && loadedBoardIdRef.current) {
                      persistCanvas();
                    }
                    setSelectedNodeId(null);
                    setSelectedEdgeId(null);
                    setHighlightedNodeId(null);
                    lastCenteredNodeRef.current = null;
                    lastSearchKeyRef.current = `${b.id}|`;
                    setActiveBoardId(b.id);
                    router.replace(`/projects/${data.project.id}/canvas?boardId=${b.id}`, {
                      scroll: false,
                    });
                  }}
                  className="flex-1 truncate text-left cursor-pointer"
                >
                  {b.name}
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setBoardMenuId(boardMenuId === b.id ? null : b.id)}
                    className="opacity-0 group-hover:opacity-100 rounded p-0.5 hover:bg-black/10 cursor-pointer"
                  >
                    <MoreVertical className="h-3 w-3" />
                  </button>
                )}
                {boardMenuId === b.id && (
                  <div className="absolute right-1 top-8 z-30 w-36 rounded-md border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg text-[var(--fg)] font-normal">
                    <button
                      onClick={() => {
                        setRenameBoard({ id: b.id, name: b.name });
                        setBoardMenuId(null);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      Rename
                    </button>
                    <button
                      onClick={() => duplicateBoard(b.id, b.name)}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      Duplicate
                    </button>
                    {canManage && data.boards.length > 1 && (
                      <button
                        onClick={() => deleteBoard(b.id)}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="border-t border-[var(--border)] p-2.5 text-[11px] text-[var(--fg-muted)]">
            {saveStatus === "saving" ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin" /> Saving...
              </span>
            ) : saveStatus === "error" ? (
              <span className="inline-flex items-center gap-1.5 text-rose-500">
                <AlertCircle className="h-3 w-3" /> Save error
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3 w-3" /> Autosaved
              </span>
            )}
          </div>
        </aside>
      )}

      {/* Main Canvas Area */}
      <div
        ref={containerRef}
        className="relative min-w-0 flex-1 h-full"
        onMouseMove={(e) => {
          // Only broadcast live cursor when another collaborator is actually connected!
          if (otherPresence.length === 0) return;
          const flowPos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          sendPresence({ cursor: flowPos });
        }}
        onClick={() => setContextMenu(null)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const archKind = e.dataTransfer.getData("application/strata-arch") as ArchKind;
          if (archKind) {
            const preset = ARCH_COMPONENTS.find((c) => c.kind === archKind);
            if (preset) {
              const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
              addArchComponent(preset, pos);
            }
            return;
          }
          const blockType = e.dataTransfer.getData("application/strata-block");
          if (!blockType) return;
          const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          addBlock(blockType, pos);
        }}
      >
        {/* Top floating controls bar */}
        <div className="pointer-events-none absolute left-3 right-3 top-3 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-sm backdrop-blur-sm">
            <button
              type="button"
              onClick={() => setShowBoardsPanel(!showBoardsPanel)}
              title="Toggle boards sidebar"
              className="rounded-md p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] cursor-pointer"
            >
              <PanelLeft className="h-3.5 w-3.5" />
            </button>
            <div className="h-4 w-px bg-[var(--border)]" />
            <span className="px-2 text-xs font-semibold truncate max-w-44">
              {data.boards.find((b) => b.id === currentBoardId)?.name ?? "Board"}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-sm backdrop-blur-sm">
            <button
              type="button"
              disabled={past.length === 0 || !canEdit}
              onClick={() => {
                const prev = undo({ nodes, edges });
                if (prev) {
                  setNodes(prev.nodes as Node[]);
                  setEdges(prev.edges as Edge[]);
                  scheduleSave(prev.nodes as Node[], prev.edges as Edge[]);
                }
              }}
              title="Undo (Cmd+Z)"
              className="rounded-md p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={future.length === 0 || !canEdit}
              onClick={() => {
                const next = redo({ nodes, edges });
                if (next) {
                  setNodes(next.nodes as Node[]);
                  setEdges(next.edges as Edge[]);
                  scheduleSave(next.nodes as Node[], next.edges as Edge[]);
                }
              }}
              title="Redo (Cmd+Shift+Z)"
              className="rounded-md p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] disabled:opacity-40 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="h-4 w-px bg-[var(--border)]" />
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setConnectMode((v) => !v);
                    setConnectSourceId(null);
                  }}
                  title="Connect mode (C): click source shape, then target shape"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer",
                    connectMode
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/40"
                      : "text-[var(--fg-muted)] hover:bg-[var(--surface-2)]"
                  )}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Connect</span>
                </button>
                <button
                  type="button"
                  onClick={autoLayoutFlow}
                  title="Auto-arrange flow left to right"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Tidy</span>
                </button>
                <div className="h-4 w-px bg-[var(--border)]" />
              </>
            )}
            <button
              type="button"
              onClick={() => setSnapToGrid(!snapToGrid)}
              title="Snap to grid"
              className={cn(
                "rounded-md p-1.5 cursor-pointer",
                snapToGrid
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--fg-muted)] hover:bg-[var(--surface-2)]"
              )}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowMinimap(!showMinimap)}
              title="Toggle minimap"
              className={cn(
                "rounded-md p-1.5 cursor-pointer",
                showMinimap
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--fg-muted)] hover:bg-[var(--surface-2)]"
              )}
            >
              <MapIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSnapshotsPanel(!showSnapshotsPanel);
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
              title="Snapshot history"
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer",
                showSnapshotsPanel
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--fg-muted)] hover:bg-[var(--surface-2)]"
              )}
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Snapshots</span>
            </button>
          </div>
        </div>

        {/* Live Collaborator Cursors Overlay */}
        {boardCursors.map((p) => {
          if (!p.cursor) return null;
          const screen = rf.flowToScreenPosition(p.cursor);
          const rect = containerRef.current?.getBoundingClientRect();
          if (!rect) return null;
          const left = screen.x - rect.left;
          const top = screen.y - rect.top;
          return (
            <div
              key={p.clientId}
              style={{ transform: `translate(${left}px, ${top}px)` }}
              className="pointer-events-none absolute left-0 top-0 z-30 transition-transform duration-75"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill={p.avatarColor}>
                <path d="M1 1l5 13 2-5 5-2L1 1z" stroke="white" strokeWidth="1.2" />
              </svg>
              <span
                className="ml-3 -mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm whitespace-nowrap"
                style={{ backgroundColor: p.avatarColor }}
              >
                {p.userName}
              </span>
            </div>
          );
        })}

        {loadingBoard && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[var(--canvas-bg)]/60">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
          </div>
        )}

        {/* Connect Mode Guidance Banner */}
        {connectMode && (
          <div className="pointer-events-none absolute left-1/2 top-14 z-20 -translate-x-1/2 rounded-full border border-emerald-500/40 bg-[var(--surface)]/95 px-3.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 shadow-md">
            {connectSourceId
              ? "Click a target shape to complete the flow arrow · Esc to cancel"
              : "Connect mode: click the starting shape · Esc to cancel"}
          </div>
        )}

        <ReactFlow
          nodes={hydratedNodes}
          edges={hydratedEdges}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={handleConnect}
          nodeTypes={canvasNodeTypes}
          edgeTypes={canvasEdgeTypes}
          connectionMode={ConnectionMode.Loose}
          connectionLineType={ConnectionLineType.SmoothStep}
          connectionLineStyle={{ stroke: "#4f46e5", strokeWidth: 2, strokeDasharray: "6 4" }}
          snapToGrid={snapToGrid}
          snapGrid={[20, 20]}
          selectionOnDrag={!connectMode}
          selectionMode={SelectionMode.Partial}
          panOnScroll
          panOnDrag={[1, 2]}
          minZoom={0.2}
          maxZoom={2.5}
          nodesDraggable={canEdit && !connectMode}
          nodesConnectable={canEdit}
          onNodeClick={(_, node) => {
            if (connectMode && canEdit && node.type !== "frame") {
              if (!connectSourceId) {
                setConnectSourceId(node.id);
                return;
              }
              if (connectSourceId === node.id) {
                setConnectSourceId(null);
                return;
              }
              // Pick smart nearest handle sides automatically
              const src = nodes.find((n) => n.id === connectSourceId);
              let sh = "right";
              let th = "left";
              if (src) {
                const dx = node.position.x - src.position.x;
                const dy = node.position.y - src.position.y;
                if (Math.abs(dx) >= Math.abs(dy)) {
                  sh = dx >= 0 ? "right" : "left";
                  th = dx >= 0 ? "left" : "right";
                } else {
                  sh = dy >= 0 ? "bottom" : "top";
                  th = dy >= 0 ? "top" : "bottom";
                }
              }
              handleConnect({
                source: connectSourceId,
                target: node.id,
                sourceHandle: sh,
                targetHandle: th,
              });
              setConnectSourceId(null);
              return;
            }
            setSelectedNodeId(node.id);
            setSelectedEdgeId(null);
            setShowSnapshotsPanel(false);
            sendPresence({ selectedNodeIds: [node.id] });
          }}
          onEdgeClick={(_, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedNodeId(null);
            setShowSnapshotsPanel(false);
          }}
          onPaneClick={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            setContextMenu(null);
            sendPresence({ selectedNodeIds: [] });
          }}
          onNodeContextMenu={(e, node) => {
            e.preventDefault();
            setSelectedNodeId(node.id);
            setContextMenu({ x: e.clientX, y: e.clientY, nodeId: node.id });
          }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="var(--canvas-dot)" />
          <Controls position="bottom-left" />
          {showMinimap && (
            <MiniMap
              position="bottom-right"
              nodeColor={(n) =>
                n.type === "goal"
                  ? "#4f46e5"
                  : n.type === "task"
                    ? "#10b981"
                    : n.type === "milestone"
                      ? "#059669"
                      : n.type === "frame"
                        ? "#cbd5e1"
                        : "#94a3b8"
              }
            />
          )}
        </ReactFlow>

        {/* Architecture Components & Blueprints Palette */}
        <ArchPalette
          open={archPaletteOpen}
          onClose={() => setArchPaletteOpen(false)}
          onAddComponent={(preset) => addArchComponent(preset)}
          onInsertTemplate={insertArchTemplate}
        />

        {/* Bottom Floating Block Toolbar */}
        {canEdit && (
          <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 flex items-center gap-0.5 overflow-x-auto max-w-[92%] rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-lg backdrop-blur-sm">
            <button
              type="button"
              onClick={() => setArchPaletteOpen((v) => !v)}
              title="System architecture components & blueprints"
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer",
                archPaletteOpen
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
              )}
            >
              <Blocks className="h-4 w-4" />
              <span>Arch</span>
            </button>
            <div className="mx-1 h-7 w-px bg-[var(--border)] shrink-0" />
            {TOOLBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/strata-block", item.type);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addBlock(item.type)}
                  title={`Add ${item.label} block (click or drag onto canvas)`}
                  className="flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[10px] font-medium text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--fg)] whitespace-nowrap cursor-pointer"
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Right-click context menu */}
        {contextMenu && canEdit && (
          <div
            style={{ position: "fixed", left: contextMenu.x, top: contextMenu.y }}
            className="z-50 w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {contextMenu.nodeId && (
              <>
                <button
                  onClick={() => {
                    duplicateNode(contextMenu.nodeId!);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Duplicate block
                </button>
                <button
                  onClick={groupSelectionIntoFrame}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <BoxSelect className="h-3.5 w-3.5" /> Group into frame
                </button>
                <button
                  onClick={() => {
                    deleteNode(contextMenu.nodeId!);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove from board
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right Contextual Side Panel */}
      {showSnapshotsPanel && currentBoardId ? (
        <SnapshotsPanel
          projectId={data.project.id}
          boardId={currentBoardId}
          canEdit={canEdit}
          onClose={() => setShowSnapshotsPanel(false)}
          onRestored={() => loadBoard(currentBoardId, true)}
        />
      ) : (
        <EntityInspector
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          onClose={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
          }}
          onUpdateNodeLocal={handleUpdateNodeLocal}
          onUpdateEdgeLocal={handleUpdateEdgeLocal}
          onDeleteNode={deleteNode}
          onDeleteEdge={deleteEdge}
          onDuplicateNode={duplicateNode}
          onAddSubGoalOnCanvas={handleAddSubGoalOnCanvas}
        />
      )}

      {/* Create Board Modal */}
      <Modal
        open={newBoardModal}
        onClose={() => setNewBoardModal(false)}
        title="Create canvas board"
        maxWidth="400px"
      >
        <form onSubmit={createBoard} className="space-y-4">
          <Input
            autoFocus
            required
            placeholder="e.g. Backend Architecture"
            value={newBoardName}
            onChange={(e) => setNewBoardName(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNewBoardModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Create board</Button>
          </div>
        </form>
      </Modal>

      {/* Rename Board Modal */}
      <Modal
        open={Boolean(renameBoard)}
        onClose={() => setRenameBoard(null)}
        title="Rename board"
        maxWidth="400px"
      >
        <form onSubmit={submitRenameBoard} className="space-y-4">
          <Input
            autoFocus
            required
            value={renameBoard?.name ?? ""}
            onChange={(e) =>
              renameBoard && setRenameBoard({ ...renameBoard, name: e.target.value })
            }
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRenameBoard(null)}>
              Cancel
            </Button>
            <Button type="submit">Save name</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function CanvasWorkspace() {
  return (
    <ReactFlowProvider>
      <CanvasWorkspaceInner />
    </ReactFlowProvider>
  );
}
