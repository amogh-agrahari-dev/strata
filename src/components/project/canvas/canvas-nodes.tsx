"use client";

import React, { memo } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import {
  Target,
  CheckSquare,
  StickyNote,
  Scale,
  FileText,
  Flag,
  ExternalLink,
  AlertOctagon,
  ChevronDown,
  ChevronRight,
  Clock,
  GitBranch,
  Link2,
  Plus,
} from "lucide-react";
import { ArchIcon } from "./arch-palette";
import type { ArchKind, DiagramShape } from "./arch-presets";
import { Avatar, Badge, ProgressBar } from "@/components/ui/primitives";
import {
  PRIORITY_META,
  STATUS_META,
  cn,
  formatCompactDate,
  safeUrl,
} from "@/lib/utils";
import type {
  ProjectDocument,
  ProjectGoal,
  ProjectMember,
  ProjectMilestone,
  ProjectTask,
} from "../project-context";

export interface CanvasNodeData extends Record<string, unknown> {
  nodeType?: string;
  entityType?: string | null;
  entityId?: string | null;
  // Hydrated live references
  goal?: ProjectGoal;
  task?: ProjectTask;
  milestone?: ProjectMilestone;
  document?: ProjectDocument;
  memberMap?: Record<string, ProjectMember>;
  subGoalCount?: number;
  // Frame data
  frameTitle?: string;
  frameColor?: string;
  collapsed?: boolean;
  onToggleCollapse?: (id: string) => void;
  // Remote collaborator selection ring color
  remoteSelectedBy?: { name: string; color: string } | null;
  isHighlighted?: boolean;
  // Non-entity block config
  title?: string;
  subtitle?: string;
  content?: string;
  color?: string;
  shape?: DiagramShape;
  archKind?: ArchKind;
  onQuickSpawn?: (nodeId: string, dir: "right" | "bottom" | "left" | "top") => void;
  isConnectSource?: boolean;
  isConnectMode?: boolean;
  context?: string;
  options?: string[];
  finalDecision?: string;
  ownerName?: string;
  url?: string;
  resourceType?: string;
}

function NodeHandles() {
  // With ConnectionMode.Loose on <ReactFlow />, using type="source" on all 4 handles
  // lets users drag a flow connector from ANY side to ANY side in ANY direction.
  return (
    <>
      <Handle type="source" position={Position.Left} id="left" />
      <Handle type="source" position={Position.Top} id="top" />
      <Handle type="source" position={Position.Right} id="right" />
      <Handle type="source" position={Position.Bottom} id="bottom" />
    </>
  );
}

function RemoteTag({ by }: { by?: { name: string; color: string } | null }) {
  if (!by) return null;
  return (
    <span
      className="pointer-events-none absolute -top-5 right-0 rounded px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-sm whitespace-nowrap"
      style={{ backgroundColor: by.color }}
    >
      {by.name}
    </span>
  );
}

export const FrameNode = memo(function FrameNode({ id, data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const color = d.frameColor || "#6366f1";
  const collapsed = Boolean(d.collapsed);

  return (
    <div
      className={cn(
        "relative h-full w-full rounded-xl border-2 transition-shadow",
        selected ? "shadow-md" : ""
      )}
      style={{
        borderColor: selected ? color : `color-mix(in srgb, ${color} 45%, transparent)`,
        backgroundColor: collapsed
          ? `color-mix(in srgb, ${color} 12%, var(--surface))`
          : `color-mix(in srgb, ${color} 6%, transparent)`,
      }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={220}
        minHeight={collapsed ? 44 : 160}
        lineStyle={{ borderColor: color }}
        handleStyle={{ width: 8, height: 8, background: color, border: "2px solid white" }}
      />
      <div
        className="flex items-center justify-between rounded-t-[10px] px-3 py-1.5 text-xs font-semibold"
        style={{
          backgroundColor: `color-mix(in srgb, ${color} 16%, var(--surface))`,
          color: "var(--fg)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              d.onToggleCollapse?.(id);
            }}
            className="nodrag rounded p-0.5 hover:bg-black/10 cursor-pointer"
            title={collapsed ? "Expand section" : "Collapse section"}
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
          <span className="truncate">{d.frameTitle || "Section"}</span>
        </div>
        {collapsed && (
          <span className="text-[10px] font-medium text-[var(--fg-muted)]">Collapsed</span>
        )}
      </div>
    </div>
  );
});

export const GoalNode = memo(function GoalNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const g = d.goal;
  const owner = g?.ownerId ? d.memberMap?.[g.ownerId] : null;
  const statusInfo = g ? STATUS_META[g.status] : STATUS_META.not_started;
  const priorityInfo = g ? PRIORITY_META[g.priority] : PRIORITY_META.medium;

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between rounded-xl border bg-[var(--surface)] p-3 shadow-xs transition-all",
        selected
          ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/20 shadow-md"
          : "border-[var(--border)] hover:border-[var(--border-strong)]",
        g?.isBlocked && "border-rose-500/60",
        d.isHighlighted && "node-highlighted"
      )}
      style={
        d.remoteSelectedBy
          ? { outline: `2px solid ${d.remoteSelectedBy.color}`, outlineOffset: 2 }
          : undefined
      }
    >
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={118}
        lineStyle={{ borderColor: "var(--accent)" }}
        handleStyle={{ width: 7, height: 7, background: "var(--accent)" }}
      />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />

      <div className="space-y-1.5 min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            <Target className="h-3 w-3" />
            Goal
          </span>
          <div className="flex items-center gap-1">
            {g?.isBlocked && (
              <span title={g.blockedReason ?? "Blocked"} className="text-rose-500">
                <AlertOctagon className="h-3.5 w-3.5" />
              </span>
            )}
            <Badge tone={statusInfo.tone as "slate" | "indigo" | "amber" | "emerald" | "rose"}>
              {statusInfo.label}
            </Badge>
          </div>
        </div>
        <div className="line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--fg)]">
          {g?.title ?? d.title ?? "Unlinked goal"}
        </div>
      </div>

      {g && (
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 text-[var(--fg-muted)]">
              <GitBranch className="h-3 w-3" />
              {d.subGoalCount ?? 0} sub ·{" "}
              {g.progressMode === "manual" ? "Manual" : "Auto"}
            </span>
            <span className="font-semibold tabular-nums">{g.computedProgress}%</span>
          </div>
          <ProgressBar value={g.computedProgress} height="xs" />
          <div className="flex items-center justify-between pt-0.5 text-[10px] text-[var(--fg-muted)]">
            <div className="flex items-center gap-1.5">
              {owner && <Avatar name={owner.name} color={owner.avatarColor} size="xs" />}
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: priorityInfo.color }}
              />
              <span>{priorityInfo.label}</span>
            </div>
            {g.dueDate && (
              <span className="inline-flex items-center gap-0.5 tabular-nums">
                <Clock className="h-2.5 w-2.5" />
                {formatCompactDate(g.dueDate)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export const TaskNode = memo(function TaskNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const t = d.task;
  const assignee = t?.assigneeId ? d.memberMap?.[t.assigneeId] : null;
  const statusInfo = t ? STATUS_META[t.status] : STATUS_META.todo;
  const priorityInfo = t ? PRIORITY_META[t.priority] : PRIORITY_META.medium;

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between rounded-xl border bg-[var(--surface)] p-2.5 shadow-xs transition-all",
        selected
          ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/20 shadow-md"
          : "border-[var(--border)] hover:border-[var(--border-strong)]",
        t?.isBlocked && "border-rose-500/60",
        d.isHighlighted && "node-highlighted"
      )}
      style={
        d.remoteSelectedBy
          ? { outline: `2px solid ${d.remoteSelectedBy.color}`, outlineOffset: 2 }
          : undefined
      }
    >
      <NodeResizer
        isVisible={selected}
        minWidth={220}
        minHeight={96}
        lineStyle={{ borderColor: "var(--accent)" }}
        handleStyle={{ width: 7, height: 7, background: "var(--accent)" }}
      />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <CheckSquare className="h-3 w-3" />
            Task
          </span>
          <div className="flex items-center gap-1">
            {t?.isBlocked && (
              <span title={t.blockedReason ?? "Blocked"} className="text-rose-500">
                <AlertOctagon className="h-3 w-3" />
              </span>
            )}
            <Badge tone={statusInfo.tone as "slate" | "zinc" | "indigo" | "amber" | "emerald"}>
              {statusInfo.label}
            </Badge>
          </div>
        </div>
        <div
          className={cn(
            "line-clamp-2 text-[12.5px] font-medium leading-snug text-[var(--fg)]",
            t?.status === "completed" && "line-through opacity-60"
          )}
        >
          {t?.title ?? d.title ?? "Unlinked task"}
        </div>
      </div>

      {t && (
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--fg-muted)]">
          <div className="flex items-center gap-1.5">
            {assignee ? (
              <Avatar name={assignee.name} color={assignee.avatarColor} size="xs" />
            ) : (
              <span className="text-[var(--fg-subtle)]">Unassigned</span>
            )}
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: priorityInfo.color }}
            />
            {t.estimatedHours ? (
              <span className="tabular-nums font-medium">{t.estimatedHours}h</span>
            ) : (
              <span className="text-[var(--fg-subtle)]">Est —</span>
            )}
          </div>
          {t.dueDate && <span className="tabular-nums">{formatCompactDate(t.dueDate)}</span>}
        </div>
      )}
    </div>
  );
});

export const MilestoneNode = memo(function MilestoneNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const m = d.milestone;
  const statusInfo = m ? STATUS_META[m.status] : STATUS_META.upcoming;

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between rounded-xl border-2 border-emerald-500/45 bg-[var(--surface)] p-3 shadow-xs",
        selected && "ring-2 ring-emerald-500/25 shadow-md",
        d.isHighlighted && "node-highlighted"
      )}
    >
      <NodeResizer isVisible={selected} minWidth={220} minHeight={96} />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <Flag className="h-3 w-3" />
            Milestone
          </span>
          <Badge tone={statusInfo.tone as "slate" | "indigo" | "emerald" | "rose"}>
            {statusInfo.label}
          </Badge>
        </div>
        <div className="text-[13px] font-semibold leading-snug text-[var(--fg)] line-clamp-2">
          {m?.title ?? d.title ?? "Milestone"}
        </div>
        {m?.completionCriteria && (
          <p className="text-[10.5px] text-[var(--fg-muted)] line-clamp-2">
            {m.completionCriteria}
          </p>
        )}
      </div>
      {m?.targetDate && (
        <div className="mt-1.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
          Target: {formatCompactDate(m.targetDate)}
        </div>
      )}
    </div>
  );
});

export const NoteNode = memo(function NoteNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const bg = d.color || "#fef3c7";

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col rounded-xl border border-amber-400/50 p-3 shadow-xs text-slate-900",
        selected && "ring-2 ring-amber-500/50 shadow-md",
        d.isHighlighted && "node-highlighted"
      )}
      style={{ backgroundColor: bg }}
    >
      <NodeResizer isVisible={selected} minWidth={180} minHeight={80} />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />
      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-800/80 mb-1">
        <StickyNote className="h-3 w-3" />
        Note
      </div>
      {d.title && <div className="text-xs font-semibold mb-1">{d.title}</div>}
      <div className="flex-1 overflow-hidden whitespace-pre-wrap text-[11.5px] leading-relaxed text-slate-800">
        {d.content || "Double-click or edit in the inspector..."}
      </div>
    </div>
  );
});

export const DecisionNode = memo(function DecisionNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between rounded-xl border border-violet-500/40 bg-[var(--surface)] p-3 shadow-xs",
        selected && "ring-2 ring-violet-500/25 shadow-md",
        d.isHighlighted && "node-highlighted"
      )}
    >
      <NodeResizer isVisible={selected} minWidth={230} minHeight={100} />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
          <Scale className="h-3 w-3" />
          Decision
        </div>
        <div className="text-[12.5px] font-semibold text-[var(--fg)] line-clamp-2">
          {d.title || "Untitled Decision"}
        </div>
        {d.context && (
          <p className="text-[10.5px] text-[var(--fg-muted)] line-clamp-2">{d.context}</p>
        )}
      </div>
      {d.finalDecision && (
        <div className="mt-2 rounded-md bg-violet-500/10 border border-violet-500/20 px-2 py-1 text-[10.5px] font-medium text-violet-800 dark:text-violet-200 truncate">
          Chosen: {d.finalDecision}
        </div>
      )}
    </div>
  );
});

export const DocumentNode = memo(function DocumentNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const doc = d.document;
  const href = safeUrl(doc?.fileUrl ?? d.url);

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between rounded-xl border border-sky-500/40 bg-[var(--surface)] p-3 shadow-xs",
        selected && "ring-2 ring-sky-500/25 shadow-md",
        d.isHighlighted && "node-highlighted"
      )}
    >
      <NodeResizer isVisible={selected} minWidth={210} minHeight={85} />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <FileText className="h-3 w-3" />
            Document
          </span>
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="nodrag text-[var(--fg-muted)] hover:text-sky-500"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
        <div className="text-[12.5px] font-semibold text-[var(--fg)] line-clamp-2">
          {doc?.name ?? d.title ?? "Project Document"}
        </div>
        {(doc?.description || d.content) && (
          <p className="text-[10.5px] text-[var(--fg-muted)] line-clamp-2">
            {doc?.description || d.content}
          </p>
        )}
      </div>
    </div>
  );
});

export const DiagramNode = memo(function DiagramNode({ id, data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const color = d.color || "#4f46e5";
  const shape = d.shape || "rectangle";
  const showQuickAdd = selected && d.onQuickSpawn && !d.isConnectMode;

  const content = (
    <>
      <div className="flex items-center justify-center gap-1.5 min-w-0 max-w-full">
        {d.archKind && (
          <span
            className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md text-white"
            style={{ backgroundColor: color }}
          >
            <ArchIcon kind={d.archKind} className="h-3 w-3 text-white" />
          </span>
        )}
        <span className="truncate text-xs font-semibold text-[var(--fg)]">
          {d.title || "Service"}
        </span>
      </div>
      {d.subtitle && (
        <div className="mt-0.5 max-w-full truncate text-[10px] text-[var(--fg-muted)] font-mono">
          {d.subtitle}
        </div>
      )}
    </>
  );

  return (
    <div
      className={cn(
        "relative h-full w-full transition-shadow",
        d.isHighlighted && "node-highlighted",
        d.isConnectSource && "ring-2 ring-emerald-500 ring-offset-2 rounded-xl",
        d.isConnectMode && !d.isConnectSource && "hover:ring-2 hover:ring-[var(--accent)]/60 rounded-xl cursor-crosshair"
      )}
      style={
        d.remoteSelectedBy
          ? { outline: `2px solid ${d.remoteSelectedBy.color}`, outlineOffset: 2 }
          : undefined
      }
    >
      <NodeResizer
        isVisible={selected}
        minWidth={110}
        minHeight={64}
        lineStyle={{ borderColor: color }}
        handleStyle={{ width: 7, height: 7, background: color }}
      />
      <RemoteTag by={d.remoteSelectedBy} />

      {shape === "circle" ? (
        <div
          className={cn(
            "flex h-full w-full flex-col items-center justify-center rounded-full border-2 bg-[var(--surface)] px-4 py-2 text-center shadow-xs",
            selected && "shadow-md"
          )}
          style={{ borderColor: color }}
        >
          {content}
        </div>
      ) : shape === "database" ? (
        <div className="relative flex h-full w-full flex-col items-center justify-center">
          <svg
            viewBox="0 0 120 90"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full drop-shadow-xs"
          >
            <path
              d="M2,16 L2,74 A58,12 0 0,0 118,74 L118,16"
              fill="var(--surface)"
              stroke={color}
              strokeWidth="2.5"
            />
            <ellipse
              cx="60"
              cy="16"
              rx="58"
              ry="12"
              fill="var(--surface)"
              stroke={color}
              strokeWidth="2.5"
            />
            <path
              d="M2,16 A58,12 0 0,0 118,16"
              fill="none"
              stroke={color}
              strokeWidth="1.5"
              strokeOpacity="0.45"
            />
          </svg>
          <div className="relative z-10 mt-3 flex flex-col items-center px-4 text-center max-w-full">
            {content}
          </div>
        </div>
      ) : shape === "queue" ? (
        <div
          className={cn(
            "flex h-full w-full flex-col items-center justify-center rounded-full border-2 border-dashed bg-[var(--surface)] px-5 py-2 text-center shadow-xs",
            selected && "shadow-md"
          )}
          style={{
            borderColor: color,
            backgroundColor: `color-mix(in srgb, ${color} 6%, var(--surface))`,
          }}
        >
          {content}
        </div>
      ) : shape === "diamond" ? (
        <div className="relative flex h-full w-full items-center justify-center">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full drop-shadow-xs"
          >
            <polygon
              points="50,3 97,50 50,97 3,50"
              fill="var(--surface)"
              stroke={color}
              strokeWidth="2.5"
            />
          </svg>
          <div className="relative z-10 flex flex-col items-center px-5 text-center max-w-full">
            {content}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "flex h-full w-full flex-col items-center justify-center rounded-xl border-2 bg-[var(--surface)] px-3.5 py-2 text-center shadow-xs",
            selected && "shadow-md"
          )}
          style={{ borderColor: color }}
        >
          {content}
        </div>
      )}

      {/* Render handles AFTER shape/SVG so they always sit on top and are easy to drag */}
      <NodeHandles />

      {/* FigJam-style quick-spawn buttons on selected architecture shapes */}
      {showQuickAdd && (
        <>
          {(
            [
              { dir: "right", cls: "top-1/2 -right-7 -translate-y-1/2" },
              { dir: "bottom", cls: "left-1/2 -bottom-7 -translate-x-1/2" },
              { dir: "left", cls: "top-1/2 -left-7 -translate-y-1/2" },
              { dir: "top", cls: "left-1/2 -top-7 -translate-x-1/2" },
            ] as const
          ).map(({ dir, cls }) => (
            <button
              key={dir}
              type="button"
              title={`Add connected component to the ${dir}`}
              onClick={(e) => {
                e.stopPropagation();
                d.onQuickSpawn?.(id, dir);
              }}
              className={cn(
                "nodrag nopan absolute z-30 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)] shadow-sm transition-transform hover:scale-115 hover:bg-[var(--accent)] hover:text-white cursor-pointer",
                cls
              )}
            >
              <Plus className="h-3 w-3" />
            </button>
          ))}
        </>
      )}
    </div>
  );
});

export const ResourceNode = memo(function ResourceNode({ data, selected }: NodeProps) {
  const d = data as CanvasNodeData;
  const href = safeUrl(d.url);

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xs",
        selected && "border-[var(--accent)] ring-2 ring-[var(--accent)]/20 shadow-md",
        d.isHighlighted && "node-highlighted"
      )}
    >
      <NodeResizer isVisible={selected} minWidth={200} minHeight={80} />
      <RemoteTag by={d.remoteSelectedBy} />
      <NodeHandles />
      <div className="space-y-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            <Link2 className="h-3 w-3" />
            {d.resourceType || "Resource"}
          </span>
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="nodrag inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--accent)] hover:underline"
            >
              Open <ExternalLink className="h-2.5 w-2.5" />
            </a>
          )}
        </div>
        <div className="text-[12.5px] font-semibold text-[var(--fg)] truncate">
          {d.title || "External Link"}
        </div>
        {d.url && (
          <div className="text-[10px] text-[var(--fg-subtle)] truncate font-mono">
            {d.url}
          </div>
        )}
      </div>
    </div>
  );
});

export const canvasNodeTypes = {
  frame: FrameNode,
  goal: GoalNode,
  task: TaskNode,
  milestone: MilestoneNode,
  note: NoteNode,
  decision: DecisionNode,
  document: DocumentNode,
  diagram: DiagramNode,
  resource: ResourceNode,
};
