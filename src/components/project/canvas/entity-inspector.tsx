"use client";

import React, { useState } from "react";
import {
  X,
  Trash2,
  Plus,
  ExternalLink,
  AlertOctagon,
  GitBranch,
  Copy,
} from "lucide-react";
import type { Edge, Node } from "@xyflow/react";
import {
  Badge,
  Button,
  Input,
  Label,
  ProgressBar,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useProject } from "../project-context";
import { CommentsThread } from "../comments-thread";
import { useToast } from "@/components/ui/toast";
import { FRAME_COLORS } from "@/lib/utils";
import type { CanvasNodeData } from "./canvas-nodes";
import type { SemanticEdgeData } from "./canvas-edges";
import { ARCH_COMPONENTS, FLOW_PRESETS, type ArchKind, type DiagramShape } from "./arch-presets";

export function EntityInspector({
  selectedNode,
  selectedEdge,
  onClose,
  onUpdateNodeLocal,
  onUpdateEdgeLocal,
  onDeleteNode,
  onDeleteEdge,
  onDuplicateNode,
  onAddSubGoalOnCanvas,
}: {
  selectedNode: Node | null;
  selectedEdge: Edge | null;
  onClose: () => void;
  onUpdateNodeLocal: (nodeId: string, patch: Partial<CanvasNodeData>) => void;
  onUpdateEdgeLocal: (edgeId: string, patch: Partial<SemanticEdgeData>) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onAddSubGoalOnCanvas: (parentGoalId: string, title: string) => Promise<void>;
}) {
  const { data, refresh, canEdit } = useProject();
  const { toast } = useToast();
  const [subGoalTitle, setSubGoalTitle] = useState("");
  const [saving, setSaving] = useState(false);

  if (!selectedNode && !selectedEdge) return null;

  async function patchGoal(goalId: string, body: Record<string, unknown>) {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${data.project.id}/goals/${goalId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to update goal", "error");
        return;
      }
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function patchTask(taskId: string, body: Record<string, unknown>) {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${data.project.id}/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to update task", "error");
        return;
      }
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function patchMilestone(msId: string, body: Record<string, unknown>) {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${data.project.id}/milestones/${msId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const json = await res.json();
        toast(json.error || "Failed to update milestone", "error");
        return;
      }
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  // Edge Inspector
  if (selectedEdge && !selectedNode) {
    const ed = (selectedEdge.data ?? {}) as SemanticEdgeData;
    return (
      <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div>
            <div className="text-xs font-semibold">Connector Properties</div>
            <div className="text-[10px] text-[var(--fg-muted)]">Relationship & visual style</div>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-[var(--surface-2)] cursor-pointer">
            <X className="h-4 w-4 text-[var(--fg-muted)]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <Label>Label</Label>
            <Input
              value={ed.label ?? ""}
              onChange={(e) => onUpdateEdgeLocal(selectedEdge.id, { label: e.target.value })}
              placeholder="e.g. HTTPS / REST, SQL Pool, Kafka..."
            />
          </div>

          <div>
            <Label>Architecture protocol presets</Label>
            <div className="flex flex-wrap gap-1.5">
              {FLOW_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateEdgeLocal(selectedEdge.id, {
                      semanticType: "flow",
                      label: preset.label,
                      color: preset.color,
                      lineStyle: preset.lineStyle,
                      edgeStyleType: preset.edgeStyleType,
                      arrowStart: preset.arrowStart,
                      arrowEnd: preset.arrowEnd,
                      animated: preset.animated,
                    })
                  }
                  className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label>Arrow direction</Label>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: "end", label: "→", title: "One-way", start: false, end: true },
                  { id: "start", label: "←", title: "Reverse", start: true, end: false },
                  { id: "both", label: "↔", title: "Bidirectional", start: true, end: true },
                  { id: "none", label: "—", title: "Undirected", start: false, end: false },
                ] as const
              ).map((dir) => {
                const active =
                  Boolean(ed.arrowStart) === dir.start &&
                  (ed.arrowEnd !== false) === dir.end;
                return (
                  <button
                    key={dir.id}
                    type="button"
                    title={dir.title}
                    onClick={() =>
                      onUpdateEdgeLocal(selectedEdge.id, {
                        arrowStart: dir.start,
                        arrowEnd: dir.end,
                      })
                    }
                    className={`h-7 rounded-md border text-xs font-semibold cursor-pointer ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border)] text-[var(--fg-muted)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {dir.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer rounded-md border border-[var(--border)] bg-[var(--surface-2)]/40 px-2.5 py-2">
            <input
              type="checkbox"
              checked={Boolean(
                ed.animated ?? (ed.semanticType === "flow" && ed.lineStyle === "dashed")
              )}
              onChange={(e) =>
                onUpdateEdgeLocal(selectedEdge.id, {
                  animated: e.target.checked,
                  lineStyle: e.target.checked ? "dashed" : ed.lineStyle === "dashed" ? "solid" : ed.lineStyle,
                })
              }
              className="accent-[var(--accent)]"
            />
            Animate data flow direction
          </label>

          <div>
            <Label>Semantic relationship</Label>
            <Select
              value={ed.semanticType ?? "depends_on"}
              onChange={(e) =>
                onUpdateEdgeLocal(selectedEdge.id, { semanticType: e.target.value })
              }
            >
              <option value="depends_on">Depends on</option>
              <option value="contributes_to">Contributes to</option>
              <option value="marks_completion">Marks completion</option>
              <option value="resource_for">Provides resource for</option>
              <option value="blocks">Blocks</option>
              <option value="flow">System flow</option>
              <option value="relates_to">Relates to</option>
            </Select>
          </div>

          {(ed.semanticType === "depends_on" || ed.semanticType === "blocks") && (
            <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-3">
              <div>
                <Label>Dependency rule</Label>
                <Select
                  value={ed.dependencyType ?? "finish_to_start"}
                  onChange={(e) =>
                    onUpdateEdgeLocal(selectedEdge.id, { dependencyType: e.target.value })
                  }
                >
                  <option value="finish_to_start">Finish-to-Start (FS)</option>
                  <option value="start_to_start">Start-to-Start (SS)</option>
                  <option value="finish_to_finish">Finish-to-Finish (FF)</option>
                  <option value="start_to_finish">Start-to-Finish (SF)</option>
                </Select>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={ed.mandatory !== false}
                  onChange={(e) =>
                    onUpdateEdgeLocal(selectedEdge.id, { mandatory: e.target.checked })
                  }
                  className="accent-[var(--accent)]"
                />
                Mandatory blocking dependency
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Path shape</Label>
              <Select
                value={ed.edgeStyleType ?? "smoothstep"}
                onChange={(e) =>
                  onUpdateEdgeLocal(selectedEdge.id, {
                    edgeStyleType: e.target.value as SemanticEdgeData["edgeStyleType"],
                  })
                }
              >
                <option value="smoothstep">Elbow</option>
                <option value="bezier">Curved</option>
                <option value="straight">Straight</option>
              </Select>
            </div>
            <div>
              <Label>Line style</Label>
              <Select
                value={ed.lineStyle ?? "solid"}
                onChange={(e) =>
                  onUpdateEdgeLocal(selectedEdge.id, {
                    lineStyle: e.target.value as SemanticEdgeData["lineStyle"],
                  })
                }
              >
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>Color</Label>
            <div className="flex gap-2">
              {["#64748b", "#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#e11d48"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateEdgeLocal(selectedEdge.id, { color: c })}
                  className={`h-6 w-6 rounded-full cursor-pointer ${
                    ed.color === c ? "ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {canEdit && (
            <div className="pt-2 border-t border-[var(--border)]">
              <Button
                variant="danger"
                size="sm"
                className="w-full"
                onClick={() => onDeleteEdge(selectedEdge.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete connector
              </Button>
            </div>
          )}
        </div>
      </aside>
    );
  }

  if (!selectedNode) return null;
  const d = (selectedNode.data ?? {}) as CanvasNodeData;
  const linkedGoal =
    selectedNode.type === "goal" && d.entityId
      ? data.goals.find((g) => g.id === d.entityId)
      : null;
  const linkedTask =
    selectedNode.type === "task" && d.entityId
      ? data.tasks.find((t) => t.id === d.entityId)
      : null;
  const linkedMilestone =
    selectedNode.type === "milestone" && d.entityId
      ? data.milestones.find((m) => m.id === d.entityId)
      : null;

  const childGoals = linkedGoal
    ? data.goals.filter((g) => g.parentGoalId === linkedGoal.id)
    : [];

  return (
    <aside className="flex h-full w-80 sm:w-84 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold capitalize truncate">
            {selectedNode.type} Block
          </div>
          <div className="text-[10px] text-[var(--fg-muted)]">
            {linkedGoal || linkedTask || linkedMilestone
              ? "Synced live with database"
              : "Canvas block properties"}
            {saving ? " · Saving..." : ""}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {canEdit && selectedNode.type !== "frame" && (
            <button
              onClick={() => onDuplicateNode(selectedNode.id)}
              title="Duplicate block"
              className="p-1 rounded hover:bg-[var(--surface-2)] text-[var(--fg-muted)] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
          {canEdit && (
            <button
              onClick={() => onDeleteNode(selectedNode.id)}
              title="Remove from board"
              className="p-1 rounded hover:bg-rose-500/10 text-[var(--fg-muted)] hover:text-rose-500 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1 rounded hover:bg-[var(--surface-2)] text-[var(--fg-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* LIVE GOAL */}
        {linkedGoal && (
          <>
            {linkedGoal.isBlocked && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertOctagon className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{linkedGoal.blockedReason || "Blocked by mandatory dependency."}</span>
              </div>
            )}
            <div>
              <Label>Goal title</Label>
              <Input
                key={linkedGoal.id + "-t"}
                defaultValue={linkedGoal.title}
                disabled={!canEdit}
                onBlur={(e) => {
                  if (e.target.value.trim() && e.target.value !== linkedGoal.title) {
                    patchGoal(linkedGoal.id, { title: e.target.value.trim() });
                  }
                }}
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                key={linkedGoal.id + "-d"}
                rows={3}
                defaultValue={linkedGoal.description}
                disabled={!canEdit}
                onBlur={(e) => {
                  if (e.target.value !== linkedGoal.description) {
                    patchGoal(linkedGoal.id, { description: e.target.value });
                  }
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Status</Label>
                <Select
                  value={linkedGoal.status}
                  disabled={!canEdit}
                  onChange={(e) => patchGoal(linkedGoal.id, { status: e.target.value })}
                >
                  <option value="not_started">Not Started</option>
                  <option value="in_progress">In Progress</option>
                  <option value="at_risk">At Risk</option>
                  <option value="blocked">Blocked</option>
                  <option value="completed">Completed</option>
                </Select>
              </div>
              <div>
                <Label>Priority</Label>
                <Select
                  value={linkedGoal.priority}
                  disabled={!canEdit}
                  onChange={(e) => patchGoal(linkedGoal.id, { priority: e.target.value })}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Owner</Label>
                <Select
                  value={linkedGoal.ownerId ?? ""}
                  disabled={!canEdit}
                  onChange={(e) =>
                    patchGoal(linkedGoal.id, { ownerId: e.target.value || null })
                  }
                >
                  <option value="">Unassigned</option>
                  {data.members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Due date</Label>
                <Input
                  type="date"
                  disabled={!canEdit}
                  value={linkedGoal.dueDate ? linkedGoal.dueDate.slice(0, 10) : ""}
                  onChange={(e) =>
                    patchGoal(linkedGoal.id, { dueDate: e.target.value || null })
                  }
                />
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Progress</span>
                <Badge tone={linkedGoal.progressMode === "manual" ? "amber" : "indigo"}>
                  {linkedGoal.progressMode === "manual" ? "Manual override" : "Auto-calculated"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <ProgressBar value={linkedGoal.computedProgress} />
                <span className="text-xs font-semibold tabular-nums w-9 text-right">
                  {linkedGoal.computedProgress}%
                </span>
              </div>
              {canEdit && (
                <div className="flex items-center gap-2 pt-1">
                  <Select
                    className="h-7 text-[11px]"
                    value={linkedGoal.progressMode}
                    onChange={(e) =>
                      patchGoal(linkedGoal.id, {
                        progressMode: e.target.value,
                        manualProgress:
                          e.target.value === "manual" ? linkedGoal.computedProgress : null,
                      })
                    }
                  >
                    <option value="auto">Auto from descendants</option>
                    <option value="manual">Manual override</option>
                  </Select>
                  {linkedGoal.progressMode === "manual" && (
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      className="h-7 w-18 text-xs"
                      value={linkedGoal.manualProgress ?? linkedGoal.computedProgress}
                      onChange={(e) =>
                        patchGoal(linkedGoal.id, {
                          manualProgress: Number(e.target.value),
                        })
                      }
                    />
                  )}
                </div>
              )}
            </div>

            {/* Sub-goals quick panel */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
                <GitBranch className="h-3.5 w-3.5" />
                Nested sub-goals ({childGoals.length})
              </div>
              {childGoals.map((cg) => (
                <div
                  key={cg.id}
                  className="flex items-center justify-between rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium">{cg.title}</span>
                  <span className="text-[11px] tabular-nums text-[var(--fg-muted)]">
                    {cg.computedProgress}%
                  </span>
                </div>
              ))}
              {canEdit && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!subGoalTitle.trim()) return;
                    await onAddSubGoalOnCanvas(linkedGoal.id, subGoalTitle.trim());
                    setSubGoalTitle("");
                  }}
                  className="flex gap-1.5"
                >
                  <Input
                    className="h-7.5 text-xs"
                    placeholder="Add sub-goal..."
                    value={subGoalTitle}
                    onChange={(e) => setSubGoalTitle(e.target.value)}
                  />
                  <Button type="submit" size="sm" className="h-7.5 px-2">
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </form>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--border)]">
              <CommentsThread entityType="goal" entityId={linkedGoal.id} />
            </div>
          </>
        )}

        {/* LIVE TASK */}
        {linkedTask && (
          <>
            {linkedTask.isBlocked && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertOctagon className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{linkedTask.blockedReason}</span>
              </div>
            )}
            <div>
              <Label>Task title</Label>
              <Input
                key={linkedTask.id + "-t"}
                defaultValue={linkedTask.title}
                disabled={!canEdit}
                onBlur={(e) => {
                  if (e.target.value.trim() && e.target.value !== linkedTask.title) {
                    patchTask(linkedTask.id, { title: e.target.value.trim() });
                  }
                }}
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                key={linkedTask.id + "-d"}
                rows={3}
                defaultValue={linkedTask.description}
                disabled={!canEdit}
                onBlur={(e) => {
                  if (e.target.value !== linkedTask.description) {
                    patchTask(linkedTask.id, { description: e.target.value });
                  }
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Status</Label>
                <Select
                  value={linkedTask.status}
                  disabled={!canEdit}
                  onChange={(e) => patchTask(linkedTask.id, { status: e.target.value })}
                >
                  <option value="backlog">Backlog</option>
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="in_review">In Review</option>
                  <option value="completed">Completed</option>
                </Select>
              </div>
              <div>
                <Label>Priority</Label>
                <Select
                  value={linkedTask.priority}
                  disabled={!canEdit}
                  onChange={(e) => patchTask(linkedTask.id, { priority: e.target.value })}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Assignee</Label>
                <Select
                  value={linkedTask.assigneeId ?? ""}
                  disabled={!canEdit}
                  onChange={(e) =>
                    patchTask(linkedTask.id, { assigneeId: e.target.value || null })
                  }
                >
                  <option value="">Unassigned</option>
                  {data.members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Estimated hours</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.5"
                  disabled={!canEdit}
                  defaultValue={linkedTask.estimatedHours ?? ""}
                  onBlur={(e) =>
                    patchTask(linkedTask.id, {
                      estimatedHours: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Parent goal</Label>
              <Select
                value={linkedTask.goalId ?? ""}
                disabled={!canEdit}
                onChange={(e) =>
                  patchTask(linkedTask.id, { goalId: e.target.value || null })
                }
              >
                <option value="">No parent goal</option>
                {data.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Start date</Label>
                <Input
                  type="date"
                  disabled={!canEdit}
                  value={linkedTask.startDate ? linkedTask.startDate.slice(0, 10) : ""}
                  onChange={(e) =>
                    patchTask(linkedTask.id, { startDate: e.target.value || null })
                  }
                />
              </div>
              <div>
                <Label>Due date</Label>
                <Input
                  type="date"
                  disabled={!canEdit}
                  value={linkedTask.dueDate ? linkedTask.dueDate.slice(0, 10) : ""}
                  onChange={(e) =>
                    patchTask(linkedTask.id, { dueDate: e.target.value || null })
                  }
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border)]">
              <CommentsThread entityType="task" entityId={linkedTask.id} />
            </div>
          </>
        )}

        {/* LIVE MILESTONE */}
        {linkedMilestone && (
          <>
            <div>
              <Label>Milestone title</Label>
              <Input
                key={linkedMilestone.id + "-t"}
                defaultValue={linkedMilestone.title}
                disabled={!canEdit}
                onBlur={(e) =>
                  patchMilestone(linkedMilestone.id, { title: e.target.value.trim() })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Status</Label>
                <Select
                  value={linkedMilestone.status}
                  disabled={!canEdit}
                  onChange={(e) =>
                    patchMilestone(linkedMilestone.id, { status: e.target.value })
                  }
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="missed">Missed</option>
                </Select>
              </div>
              <div>
                <Label>Target date</Label>
                <Input
                  type="date"
                  disabled={!canEdit}
                  value={
                    linkedMilestone.targetDate ? linkedMilestone.targetDate.slice(0, 10) : ""
                  }
                  onChange={(e) =>
                    patchMilestone(linkedMilestone.id, {
                      targetDate: e.target.value || null,
                    })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Completion criteria</Label>
              <Textarea
                rows={3}
                defaultValue={linkedMilestone.completionCriteria}
                disabled={!canEdit}
                onBlur={(e) =>
                  patchMilestone(linkedMilestone.id, { completionCriteria: e.target.value })
                }
              />
            </div>
          </>
        )}

        {/* FRAME */}
        {selectedNode.type === "frame" && (
          <>
            <div>
              <Label>Frame name</Label>
              <Input
                value={d.frameTitle ?? ""}
                disabled={!canEdit}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { frameTitle: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Frame color</Label>
              <div className="flex flex-wrap gap-2">
                {FRAME_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onUpdateNodeLocal(selectedNode.id, { frameColor: c })}
                    className={`h-6 w-6 rounded-full cursor-pointer ${
                      d.frameColor === c ? "ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        {/* NOTE */}
        {selectedNode.type === "note" && (
          <>
            <div>
              <Label>Note title</Label>
              <Input
                value={d.title ?? ""}
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { title: e.target.value })}
              />
            </div>
            <div>
              <Label>Content</Label>
              <Textarea
                rows={6}
                value={d.content ?? ""}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { content: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Tint color</Label>
              <div className="flex gap-2">
                {["#fef3c7", "#dbeafe", "#dcfce7", "#fce7f3", "#f1f5f9"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onUpdateNodeLocal(selectedNode.id, { color: c })}
                    className={`h-6 w-6 rounded-full border border-black/10 cursor-pointer ${
                      d.color === c ? "ring-2 ring-offset-1 ring-[var(--accent)]" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="pt-2 border-t border-[var(--border)]">
              <CommentsThread entityType="canvas_node" entityId={selectedNode.id} />
            </div>
          </>
        )}

        {/* DECISION */}
        {selectedNode.type === "decision" && (
          <>
            <div>
              <Label>Decision title</Label>
              <Input
                value={d.title ?? ""}
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { title: e.target.value })}
              />
            </div>
            <div>
              <Label>Context</Label>
              <Textarea
                rows={3}
                value={d.context ?? ""}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { context: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Options (one per line)</Label>
              <Textarea
                rows={3}
                value={(d.options ?? []).join("\n")}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, {
                    options: e.target.value.split("\n"),
                  })
                }
              />
            </div>
            <div>
              <Label>Final decision</Label>
              <Input
                value={d.finalDecision ?? ""}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { finalDecision: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Decision owner</Label>
              <Input
                value={d.ownerName ?? ""}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { ownerName: e.target.value })
                }
              />
            </div>
          </>
        )}

        {/* DIAGRAM / ARCHITECTURE BLOCK */}
        {selectedNode.type === "diagram" && (
          <>
            <div>
              <Label>Component name</Label>
              <Input
                value={d.title ?? ""}
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { title: e.target.value })}
                placeholder="e.g. Order API Service"
              />
            </div>
            <div>
              <Label>Tech / protocol subtitle</Label>
              <Input
                value={d.subtitle ?? ""}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { subtitle: e.target.value })
                }
                placeholder="e.g. FastAPI · :8000"
              />
            </div>
            <div>
              <Label>Architecture role / icon</Label>
              <Select
                value={d.archKind ?? "service"}
                onChange={(e) => {
                  const kind = e.target.value as ArchKind;
                  const preset = ARCH_COMPONENTS.find((p) => p.kind === kind);
                  onUpdateNodeLocal(selectedNode.id, {
                    archKind: kind,
                    ...(preset ? { color: preset.color, shape: preset.shape } : {}),
                  });
                }}
              >
                {ARCH_COMPONENTS.map((c) => (
                  <option key={c.kind} value={c.kind}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Shape</Label>
              <Select
                value={d.shape ?? "rectangle"}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, {
                    shape: e.target.value as DiagramShape,
                  })
                }
              >
                <option value="rectangle">Service Box (Rectangle)</option>
                <option value="database">Database / Storage (Cylinder)</option>
                <option value="queue">Message Queue (Pill)</option>
                <option value="circle">Cache / Node (Circle)</option>
                <option value="diamond">Gateway / Router (Diamond)</option>
              </Select>
            </div>
            <div>
              <Label>Accent color</Label>
              <div className="flex flex-wrap gap-2">
                {FRAME_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onUpdateNodeLocal(selectedNode.id, { color: c })}
                    className={`h-6 w-6 rounded-full cursor-pointer ${
                      d.color === c ? "ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        {/* RESOURCE */}
        {selectedNode.type === "resource" && (
          <>
            <div>
              <Label>Title</Label>
              <Input
                value={d.title ?? ""}
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { title: e.target.value })}
              />
            </div>
            <div>
              <Label>URL</Label>
              <Input
                value={d.url ?? ""}
                placeholder="https://..."
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { url: e.target.value })}
              />
            </div>
            <div>
              <Label>Type</Label>
              <Select
                value={d.resourceType ?? "documentation"}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { resourceType: e.target.value })
                }
              >
                <option value="documentation">Documentation</option>
                <option value="github">GitHub Repository</option>
                <option value="design">Design / Figma</option>
                <option value="reference">Reference Link</option>
              </Select>
            </div>
            {d.url && (
              <a
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                Open resource <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </>
        )}

        {/* DOCUMENT */}
        {selectedNode.type === "document" && (
          <>
            <div>
              <Label>Document title</Label>
              <Input
                value={d.title ?? d.document?.name ?? ""}
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { title: e.target.value })}
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={d.content ?? d.document?.description ?? ""}
                onChange={(e) =>
                  onUpdateNodeLocal(selectedNode.id, { content: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Document URL</Label>
              <Input
                value={d.url ?? d.document?.fileUrl ?? ""}
                placeholder="https://..."
                onChange={(e) => onUpdateNodeLocal(selectedNode.id, { url: e.target.value })}
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
