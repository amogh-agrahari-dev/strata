"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  ChevronDown,
  Plus,
  LayoutGrid,
  GitBranch,
  List,
  Columns3,
  AlertOctagon,
  Trash2,
  Link2,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
  ProgressBar,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useProject, type ProjectGoal } from "../project-context";
import { CommentsThread } from "../comments-thread";
import { useToast } from "@/components/ui/toast";
import { PRIORITY_META, STATUS_META, cn, formatCompactDate } from "@/lib/utils";

export function GoalsView() {
  const { data, refresh, canEdit } = useProject();
  const { toast } = useToast();
  const router = useRouter();
  const [view, setView] = useState<"tree" | "list" | "kanban">("tree");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(data.goals.map((g) => g.id)));
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newDue, setNewDue] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newPriority, setNewPriority] = useState("medium");

  const [boardPicker, setBoardPicker] = useState<{
    entityType: "goal" | "task";
    entityId: string;
    title: string;
    locations: Array<{ nodeId: string; boardId: string; boardName: string }>;
  } | null>(null);

  const [depSourceId, setDepSourceId] = useState("");
  const [depType, setDepType] = useState("finish_to_start");
  const [goalToDelete, setGoalToDelete] = useState<ProjectGoal | null>(null);
  const [cascadeDelete, setCascadeDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const memberMap = useMemo(
    () => new Map(data.members.map((m) => [m.userId, m])),
    [data.members]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, ProjectGoal[]>();
    for (const g of data.goals) {
      const k = g.parentGoalId ?? null;
      const list = map.get(k) ?? [];
      list.push(g);
      map.set(k, list);
    }
    return map;
  }, [data.goals]);

  const selectedGoal = data.goals.find((g) => g.id === selectedGoalId) ?? null;

  async function createGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch(`/api/projects/${data.project.id}/goals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        description: newDesc.trim(),
        parentGoalId: createParentId,
        priority: newPriority,
        ownerId: newOwner || null,
        dueDate: newDue || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Failed to create goal", "error");
      return;
    }
    setNewTitle("");
    setNewDesc("");
    setNewDue("");
    setCreateOpen(false);
    if (createParentId) {
      setExpanded((prev) => new Set([...prev, createParentId]));
    }
    await refresh();
    toast("Goal created", "success");
  }

  async function patchGoal(goalId: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/projects/${data.project.id}/goals/${goalId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not update goal", "error");
      return;
    }
    await refresh();
  }

  function countDescendants(rootId: string): number {
    let count = 0;
    const stack = [rootId];
    const visited = new Set([rootId]);
    while (stack.length > 0) {
      const curr = stack.pop()!;
      for (const child of childrenByParent.get(curr) ?? []) {
        if (!visited.has(child.id)) {
          visited.add(child.id);
          count++;
          stack.push(child.id);
        }
      }
    }
    return count;
  }

  async function confirmDeleteGoal() {
    if (!goalToDelete) return;
    setDeleting(true);
    try {
      const qs = cascadeDelete ? "?cascade=true" : "";
      const res = await fetch(
        `/api/projects/${data.project.id}/goals/${goalToDelete.id}${qs}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(json.error || "Could not delete goal", "error");
        return;
      }
      if (selectedGoalId === goalToDelete.id) setSelectedGoalId(null);
      const deletedTitle = goalToDelete.title;
      setGoalToDelete(null);
      setCascadeDelete(false);
      await refresh();
      toast(
        json.deletedCount > 1
          ? `Deleted "${deletedTitle}" and ${json.deletedCount - 1} sub-goals`
          : `Deleted goal "${deletedTitle}"`,
        "success"
      );
    } finally {
      setDeleting(false);
    }
  }

  async function jumpToCanvas(goal: ProjectGoal) {
    const res = await fetch(
      `/api/projects/${data.project.id}/entity-locations?entityType=goal&entityId=${encodeURIComponent(
        goal.id
      )}`
    );
    const json = await res.json();
    const locs = (json.locations ?? []) as Array<{
      nodeId: string;
      boardId: string;
      boardName: string;
    }>;
    if (locs.length === 1) {
      router.push(
        `/projects/${data.project.id}/canvas?boardId=${locs[0].boardId}&focusNodeId=${locs[0].nodeId}`
      );
    } else {
      setBoardPicker({
        entityType: "goal",
        entityId: goal.id,
        title: goal.title,
        locations: locs,
      });
    }
  }

  async function addToBoard(boardId: string, entityId: string) {
    const res = await fetch(`/api/projects/${data.project.id}/entity-locations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ boardId, entityType: "goal", entityId }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not add to board", "error");
      return;
    }
    setBoardPicker(null);
    await refresh();
    const extra = Math.max(0, (json.addedNodesCount ?? 1) - (json.alreadyExists ? 0 : 1));
    if (extra > 0) {
      toast(`Added goal and ${extra} connected ${extra === 1 ? "sub-goal" : "sub-goals"} to board`, "success");
    } else if (!json.alreadyExists) {
      toast("Added goal to board", "success");
    }
    router.push(
      `/projects/${data.project.id}/canvas?boardId=${boardId}&focusNodeId=${json.node.id}`
    );
  }

  async function addDependency(targetGoalId: string) {
    if (!depSourceId) return;
    const res = await fetch(`/api/projects/${data.project.id}/goal-relationships`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceGoalId: depSourceId,
        targetGoalId,
        type: depType,
        mandatory: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not add dependency", "error");
      return;
    }
    setDepSourceId("");
    await refresh();
    toast("Dependency added", "success");
  }

  function renderTreeRows(parentId: string | null, depth: number): React.ReactNode[] {
    const list = childrenByParent.get(parentId) ?? [];
    const out: React.ReactNode[] = [];
    for (const g of list) {
      const children = childrenByParent.get(g.id) ?? [];
      const linkedTasks = data.tasks.filter((t) => t.goalId === g.id);
      const isOpen = expanded.has(g.id);
      const owner = g.ownerId ? memberMap.get(g.ownerId) : null;
      const statusInfo = STATUS_META[g.status];
      const priorityInfo = PRIORITY_META[g.priority];

      out.push(
        <div
          key={g.id}
          className={cn(
            "group flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-3 py-2.5 text-[13px] transition-colors hover:bg-[var(--surface-2)]/50",
            selectedGoalId === g.id && "bg-[var(--accent-soft)]/50"
          )}
          style={{ paddingLeft: `${12 + depth * 24}px` }}
        >
          <button
            type="button"
            onClick={() =>
              setExpanded((prev) => {
                const next = new Set(prev);
                if (next.has(g.id)) next.delete(g.id);
                else next.add(g.id);
                return next;
              })
            }
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-3)] text-[var(--fg-muted)] cursor-pointer"
          >
            {children.length > 0 ? (
              isOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSelectedGoalId(g.id)}
            className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
          >
            <span className="truncate font-medium text-[var(--fg)]">{g.title}</span>
            {g.isBlocked && (
              <span
                title={g.blockedReason ?? "Blocked"}
                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400"
              >
                <AlertOctagon className="h-3 w-3" /> Blocked
              </span>
            )}
            <span className="hidden sm:inline text-[11px] text-[var(--fg-subtle)]">
              {children.length > 0 ? `${children.length} sub` : ""}
              {children.length > 0 && linkedTasks.length > 0 ? " · " : ""}
              {linkedTasks.length > 0 ? `${linkedTasks.length} tasks` : ""}
            </span>
          </button>

          <div className="flex items-center gap-3">
            <Badge tone={statusInfo.tone as "slate" | "indigo" | "amber" | "emerald" | "rose"}>
              {statusInfo.label}
            </Badge>
            <div className="hidden md:flex items-center gap-1.5 w-28">
              <ProgressBar value={g.computedProgress} height="xs" />
              <span className="text-[11px] font-semibold tabular-nums w-8 text-right">
                {g.computedProgress}%
              </span>
            </div>
            <span
              className="hidden lg:inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: priorityInfo.color }}
              title={priorityInfo.label}
            />
            {owner && <Avatar name={owner.name} color={owner.avatarColor} size="xs" />}
            <span className="hidden sm:inline w-14 text-right text-[11px] tabular-nums text-[var(--fg-muted)]">
              {g.dueDate ? formatCompactDate(g.dueDate) : "—"}
            </span>
            <button
              type="button"
              onClick={() => jumpToCanvas(g)}
              title="Open on visual canvas"
              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1 text-[10px] font-medium text-[var(--fg-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              <LayoutGrid className="h-3 w-3" />
              <span className="hidden sm:inline">Canvas</span>
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCreateParentId(g.id);
                    setCreateOpen(true);
                  }}
                  title="Add nested sub-goal"
                  className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCascadeDelete(false);
                    setGoalToDelete(g);
                  }}
                  title="Delete goal"
                  aria-label={`Delete goal ${g.title}`}
                  className="rounded p-1 text-[var(--fg-subtle)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      );

      if (isOpen && children.length > 0) {
        out.push(...renderTreeRows(g.id, depth + 1));
      }
    }
    return out;
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-110px)]">
      <div className="flex-1 min-w-0 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Nested Goals & Objectives</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Unlimited practical nesting depth with automatic rollup progress & bidirectional canvas linking.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
              {(
                [
                  { id: "tree", icon: GitBranch, label: "Tree" },
                  { id: "list", icon: List, label: "List" },
                  { id: "kanban", icon: Columns3, label: "Kanban" },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setView(opt.id)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer",
                      view === opt.id
                        ? "bg-[var(--surface-2)] text-[var(--fg)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {canEdit && (
              <Button
                size="sm"
                onClick={() => {
                  setCreateParentId(null);
                  setCreateOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                New goal
              </Button>
            )}
          </div>
        </div>

        {data.goals.length === 0 ? (
          <EmptyState
            icon={<GitBranch className="h-5 w-5" />}
            title="No goals defined yet"
            description="Create top-level objectives and break them into nested sub-goals and tasks."
            action={
              canEdit && (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Create first goal
                </Button>
              )
            }
          />
        ) : view === "tree" ? (
          <Card className="overflow-hidden">{renderTreeRows(null, 0)}</Card>
        ) : view === "list" ? (
          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Goals table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Goal</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Owner</th>
                    <th>Due</th>
                    <th>Canvas</th>
                    {canEdit && <th className="w-10" aria-label="Actions" />}
                  </tr>
                </thead>
                <tbody>
                  {data.goals.map((g) => {
                    const owner = g.ownerId ? memberMap.get(g.ownerId) : null;
                    const parent = g.parentGoalId
                      ? data.goals.find((x) => x.id === g.parentGoalId)
                      : null;
                    return (
                      <tr key={g.id} onClick={() => setSelectedGoalId(g.id)} className="cursor-pointer">
                        <td>
                          <div className="font-medium text-[var(--fg)]">{g.title}</div>
                          {parent && (
                            <div className="text-[10px] text-[var(--fg-subtle)]">
                              Sub-goal of {parent.title}
                            </div>
                          )}
                        </td>
                        <td>
                          <Badge
                            tone={
                              STATUS_META[g.status].tone as
                                | "slate"
                                | "indigo"
                                | "amber"
                                | "emerald"
                                | "rose"
                            }
                          >
                            {STATUS_META[g.status].label}
                          </Badge>
                        </td>
                        <td className="w-36">
                          <div className="flex items-center gap-2">
                            <ProgressBar value={g.computedProgress} height="xs" />
                            <span className="text-xs tabular-nums w-8 text-right">
                              {g.computedProgress}%
                            </span>
                          </div>
                        </td>
                        <td>
                          {owner ? (
                            <div className="flex items-center gap-1.5">
                              <Avatar name={owner.name} color={owner.avatarColor} size="xs" />
                              <span className="text-xs">{owner.name}</span>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="text-xs tabular-nums text-[var(--fg-muted)]">
                          {formatCompactDate(g.dueDate)}
                        </td>
                        <td>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              jumpToCanvas(g);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            <LayoutGrid className="h-3 w-3" /> Open
                          </button>
                        </td>
                        {canEdit && (
                          <td>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCascadeDelete(false);
                                setGoalToDelete(g);
                              }}
                              title="Delete goal"
                              aria-label={`Delete goal ${g.title}`}
                              className="rounded p-1 text-[var(--fg-subtle)] hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {(["not_started", "in_progress", "at_risk", "blocked", "completed"] as const).map(
              (col) => {
                const items = data.goals.filter((g) => g.status === col);
                return (
                  <div
                    key={col}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-semibold">{STATUS_META[col].label}</span>
                      <span className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                        {items.length}
                      </span>
                    </div>
                    {items.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => setSelectedGoalId(g.id)}
                        className="w-full text-left rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2 hover:border-[var(--accent)] cursor-pointer"
                      >
                        <div className="text-xs font-medium line-clamp-2">{g.title}</div>
                        <ProgressBar value={g.computedProgress} height="xs" />
                        <div className="flex items-center justify-between text-[10px] text-[var(--fg-muted)]">
                          <span className="tabular-nums">{g.computedProgress}%</span>
                          <span>{formatCompactDate(g.dueDate)}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              }
            )}
          </div>
        )}
      </div>

      {/* Goal Details Side Drawer */}
      {selectedGoal && (
        <aside className="w-full lg:w-88 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--surface)] p-4 space-y-4 overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold leading-snug">{selectedGoal.title}</h3>
            <div className="flex items-center gap-1">
              {canEdit && (
                <button
                  onClick={() => {
                    setCascadeDelete(false);
                    setGoalToDelete(selectedGoal);
                  }}
                  title="Delete goal"
                  aria-label="Delete goal"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
              <button
                onClick={() => setSelectedGoalId(null)}
                className="text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] px-1.5 py-0.5 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <Button size="sm" variant="outline" className="w-full" onClick={() => jumpToCanvas(selectedGoal)}>
            <LayoutGrid className="h-3.5 w-3.5 text-[var(--accent)]" />
            Locate on visual canvas
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Status</Label>
              <Select
                value={selectedGoal.status}
                disabled={!canEdit}
                onChange={(e) => patchGoal(selectedGoal.id, { status: e.target.value })}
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
                value={selectedGoal.priority}
                disabled={!canEdit}
                onChange={(e) => patchGoal(selectedGoal.id, { priority: e.target.value })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Progress rollup</span>
              <Badge tone={selectedGoal.progressMode === "manual" ? "amber" : "indigo"}>
                {selectedGoal.progressMode === "manual" ? "Manual" : "Auto"}
              </Badge>
            </div>
            <ProgressBar value={selectedGoal.computedProgress} />
            <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
              <span className="tabular-nums font-semibold text-[var(--fg)]">
                {selectedGoal.computedProgress}%
              </span>
              {canEdit && (
                <button
                  onClick={() =>
                    patchGoal(selectedGoal.id, {
                      progressMode: selectedGoal.progressMode === "auto" ? "manual" : "auto",
                      manualProgress:
                        selectedGoal.progressMode === "auto"
                          ? selectedGoal.computedProgress
                          : null,
                    })
                  }
                  className="text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Switch to {selectedGoal.progressMode === "auto" ? "manual" : "auto"}
                </button>
              )}
            </div>
            {selectedGoal.progressMode === "manual" && canEdit && (
              <input
                type="range"
                min={0}
                max={100}
                value={selectedGoal.manualProgress ?? selectedGoal.computedProgress}
                onChange={(e) =>
                  patchGoal(selectedGoal.id, { manualProgress: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />
            )}
          </div>

          {/* Dependencies */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
              <Link2 className="h-3.5 w-3.5" />
              Goal Dependencies
            </div>
            {data.goalRelationships
              .filter((r) => r.targetGoalId === selectedGoal.id)
              .map((r) => {
                const src = data.goals.find((x) => x.id === r.sourceGoalId);
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded border border-[var(--border)] px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate">
                      Waits on <strong>{src?.title ?? r.sourceGoalId}</strong> ({r.type.replaceAll("_", "-")})
                    </span>
                    {canEdit && (
                      <button
                        onClick={async () => {
                          await fetch(
                            `/api/projects/${data.project.id}/goal-relationships?id=${r.id}`,
                            { method: "DELETE" }
                          );
                          await refresh();
                        }}
                        className="text-rose-500 text-[10px] hover:underline ml-2 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            {canEdit && (
              <div className="flex gap-1.5">
                <Select
                  className="h-7.5 text-xs"
                  value={depSourceId}
                  onChange={(e) => setDepSourceId(e.target.value)}
                >
                  <option value="">Prerequisite goal...</option>
                  {data.goals
                    .filter((g) => g.id !== selectedGoal.id)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                </Select>
                <Select
                  className="h-7.5 w-20 text-xs"
                  value={depType}
                  onChange={(e) => setDepType(e.target.value)}
                >
                  <option value="finish_to_start">FS</option>
                  <option value="start_to_start">SS</option>
                  <option value="finish_to_finish">FF</option>
                  <option value="start_to_finish">SF</option>
                </Select>
                <Button
                  size="sm"
                  className="h-7.5 px-2.5"
                  disabled={!depSourceId}
                  onClick={() => addDependency(selectedGoal.id)}
                >
                  Add
                </Button>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[var(--border)]">
            <CommentsThread entityType="goal" entityId={selectedGoal.id} />
          </div>
        </aside>
      )}

      {/* Create Goal Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={createParentId ? "Create nested sub-goal" : "Create goal"}
      >
        <form onSubmit={createGoal} className="space-y-3.5">
          <div>
            <Label>Title</Label>
            <Input
              autoFocus
              required
              placeholder="e.g. Build Design System"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <Label>Priority</Label>
              <Select value={newPriority} onChange={(e) => setNewPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <Label>Owner</Label>
              <Select value={newOwner} onChange={(e) => setNewOwner(e.target.value)}>
                <option value="">Me</option>
                {data.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Due date</Label>
              <Input type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create goal</Button>
          </div>
        </form>
      </Modal>

      {/* Bidirectional Board Picker Modal */}
      <Modal
        open={Boolean(boardPicker)}
        onClose={() => setBoardPicker(null)}
        title={`Open "${boardPicker?.title}" on Canvas`}
        maxWidth="440px"
      >
        <div className="space-y-4">
          {boardPicker && boardPicker.locations.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--fg-muted)]">
                Existing representations
              </div>
              {boardPicker.locations.map((loc) => (
                <button
                  key={loc.nodeId}
                  onClick={() => {
                    setBoardPicker(null);
                    router.push(
                      `/projects/${data.project.id}/canvas?boardId=${loc.boardId}&focusNodeId=${loc.nodeId}`
                    );
                  }}
                  className="flex w-full items-center justify-between rounded-md border border-[var(--border)] px-3 py-2 text-xs font-medium hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40 cursor-pointer"
                >
                  <span>{loc.boardName}</span>
                  <span className="text-[var(--accent)]">Jump →</span>
                </button>
              ))}
            </div>
          )}
          {canEdit && boardPicker && (
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <div className="text-xs font-semibold text-[var(--fg-muted)]">
                Place on a canvas board
              </div>
              {data.boards.map((b) => (
                <button
                  key={b.id}
                  onClick={() => addToBoard(b.id, boardPicker.entityId)}
                  className="flex w-full items-center justify-between rounded-md border border-dashed border-[var(--border-strong)] px-3 py-2 text-xs hover:border-[var(--accent)] cursor-pointer"
                >
                  <span>{b.name}</span>
                  <span className="inline-flex items-center gap-1 text-[var(--fg-muted)]">
                    <Plus className="h-3 w-3" /> Add to board
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Goal Confirmation Modal */}
      <Modal
        open={Boolean(goalToDelete)}
        onClose={() => {
          setGoalToDelete(null);
          setCascadeDelete(false);
        }}
        title="Delete goal?"
        maxWidth="440px"
      >
        {goalToDelete && (() => {
          const descendantCount = countDescendants(goalToDelete.id);
          const linkedTasksCount = data.tasks.filter((t) => t.goalId === goalToDelete.id).length;
          return (
            <div className="space-y-4">
              <p className="text-[13px] text-[var(--fg)] leading-relaxed">
                Are you sure you want to delete{" "}
                <strong>&ldquo;{goalToDelete.title}&rdquo;</strong>? Any linked canvas
                blocks for this goal will also be removed, and project progress will recalculate.
              </p>

              {(descendantCount > 0 || linkedTasksCount > 0) && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 space-y-2 text-xs">
                  {linkedTasksCount > 0 && (
                    <div className="text-[var(--fg-muted)]">
                      {linkedTasksCount} linked {linkedTasksCount === 1 ? "task" : "tasks"} will
                      be kept and unlinked from this goal.
                    </div>
                  )}
                  {descendantCount > 0 && (
                    <label className="flex items-start gap-2 cursor-pointer text-[var(--fg)]">
                      <input
                        type="checkbox"
                        checked={cascadeDelete}
                        onChange={(e) => setCascadeDelete(e.target.checked)}
                        className="mt-0.5 accent-rose-600"
                      />
                      <span>
                        Also delete <strong>{descendantCount}</strong> nested{" "}
                        {descendantCount === 1 ? "sub-goal" : "sub-goals"} (otherwise they move up
                        one level).
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  autoFocus
                  onClick={() => {
                    setGoalToDelete(null);
                    setCascadeDelete(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={deleting}
                  onClick={confirmDeleteGoal}
                >
                  {deleting
                    ? "Deleting..."
                    : cascadeDelete && descendantCount > 0
                      ? `Delete goal + ${descendantCount} sub-goals`
                      : "Delete goal"}
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
