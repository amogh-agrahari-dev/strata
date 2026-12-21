"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Columns3,
  Table2,
  List,
  Calendar,
  AlertOctagon,
  LayoutGrid,
  CheckSquare,
  Trash2,
  Link2,
} from "lucide-react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from "date-fns";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useProject, type ProjectTask } from "../project-context";
import { CommentsThread } from "../comments-thread";
import { useToast } from "@/components/ui/toast";
import { PRIORITY_META, STATUS_META, cn, formatCompactDate } from "@/lib/utils";

const TASK_STATUSES = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "completed",
] as const;

export function TasksView() {
  const { data, refresh, canEdit } = useProject();
  const { toast } = useToast();
  const router = useRouter();
  const [view, setView] = useState<"kanban" | "table" | "list" | "calendar">("kanban");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newGoalId, setNewGoalId] = useState("");
  const [newAssigneeId, setNewAssigneeId] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [newDue, setNewDue] = useState("");
  const [newHours, setNewHours] = useState("");
  const [checklistDraft, setChecklistDraft] = useState("");
  const [depPredId, setDepPredId] = useState("");

  const memberMap = useMemo(
    () => new Map(data.members.map((m) => [m.userId, m])),
    [data.members]
  );
  const goalMap = useMemo(
    () => new Map(data.goals.map((g) => [g.id, g.title])),
    [data.goals]
  );

  const selectedTask = data.tasks.find((t) => t.id === selectedTaskId) ?? null;
  const selectedChecklist = data.checklists.filter((c) => c.taskId === selectedTaskId);

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch(`/api/projects/${data.project.id}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        description: newDesc.trim(),
        goalId: newGoalId || null,
        assigneeId: newAssigneeId || null,
        priority: newPriority,
        dueDate: newDue || null,
        estimatedHours: newHours ? Number(newHours) : null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Failed to create task", "error");
      return;
    }
    setNewTitle("");
    setNewDesc("");
    setNewHours("");
    setCreateOpen(false);
    await refresh();
    toast("Task created", "success");
  }

  async function patchTask(taskId: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/projects/${data.project.id}/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not update task", "error");
      return;
    }
    await refresh();
  }

  async function deleteTask(taskId: string) {
    const res = await fetch(`/api/projects/${data.project.id}/tasks/${taskId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSelectedTaskId(null);
      await refresh();
      toast("Task deleted", "success");
    }
  }

  async function openOnCanvas(task: ProjectTask) {
    const res = await fetch(
      `/api/projects/${data.project.id}/entity-locations?entityType=task&entityId=${encodeURIComponent(
        task.id
      )}`
    );
    const json = await res.json();
    const loc = json.locations?.[0];
    if (loc) {
      router.push(
        `/projects/${data.project.id}/canvas?boardId=${loc.boardId}&focusNodeId=${loc.nodeId}`
      );
    } else if (data.boards[0]) {
      const placed = await fetch(`/api/projects/${data.project.id}/entity-locations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId: data.boards[0].id,
          entityType: "task",
          entityId: task.id,
        }),
      });
      const pj = await placed.json();
      await refresh();
      router.push(
        `/projects/${data.project.id}/canvas?boardId=${data.boards[0].id}&focusNodeId=${pj.node.id}`
      );
    }
  }

  async function addTaskDep(successorTaskId: string) {
    if (!depPredId) return;
    const res = await fetch(`/api/projects/${data.project.id}/task-dependencies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        predecessorTaskId: depPredId,
        successorTaskId,
        type: "finish_to_start",
        mandatory: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not add dependency", "error");
      return;
    }
    setDepPredId("");
    await refresh();
    toast("Dependency added", "success");
  }

  const today = new Date();
  const monthDays = eachDayOfInterval({
    start: startOfMonth(today),
    end: endOfMonth(today),
  });

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-110px)]">
      <div className="flex-1 min-w-0 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Task Execution</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Drag across columns to update status. Completing tasks automatically recalculates goal & project progress.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
              {(
                [
                  { id: "kanban", icon: Columns3, label: "Kanban" },
                  { id: "table", icon: Table2, label: "Table" },
                  { id: "list", icon: List, label: "List" },
                  { id: "calendar", icon: Calendar, label: "Calendar" },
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
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New task
              </Button>
            )}
          </div>
        </div>

        {data.tasks.length === 0 ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" />}
            title="No tasks yet"
            description="Add actionable tasks linked to your goals with assignees, effort estimates, and dependencies."
            action={
              canEdit && (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Create first task
                </Button>
              )
            }
          />
        ) : view === "kanban" ? (
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {TASK_STATUSES.map((status) => {
              const items = data.tasks.filter((t) => t.status === status);
              return (
                <div
                  key={status}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragTaskId && canEdit) {
                      patchTask(dragTaskId, { status });
                      setDragTaskId(null);
                    }
                  }}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 p-2.5 space-y-2 min-h-72"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold">{STATUS_META[status].label}</span>
                    <span className="text-[11px] font-medium text-[var(--fg-muted)] tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  {items.map((t) => {
                    const assignee = t.assigneeId ? memberMap.get(t.assigneeId) : null;
                    const pMeta = PRIORITY_META[t.priority];
                    return (
                      <div
                        key={t.id}
                        draggable={canEdit}
                        onDragStart={() => setDragTaskId(t.id)}
                        onClick={() => setSelectedTaskId(t.id)}
                        className={cn(
                          "rounded-md border bg-[var(--surface)] p-2.5 space-y-2 cursor-pointer transition-all hover:border-[var(--accent)]",
                          t.isBlocked ? "border-rose-500/50" : "border-[var(--border)]",
                          selectedTaskId === t.id && "ring-2 ring-[var(--accent)]/25 border-[var(--accent)]"
                        )}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-xs font-medium leading-snug line-clamp-2">
                            {t.title}
                          </span>
                          {t.isBlocked && (
                            <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                          )}
                        </div>
                        {t.goalId && goalMap.get(t.goalId) && (
                          <div className="text-[10px] text-[var(--accent)] truncate">
                            {goalMap.get(t.goalId)}
                          </div>
                        )}
                        <div className="flex items-center justify-between text-[10px] text-[var(--fg-muted)]">
                          <div className="flex items-center gap-1.5">
                            {assignee && (
                              <Avatar name={assignee.name} color={assignee.avatarColor} size="xs" />
                            )}
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: pMeta.color }}
                            />
                            {t.estimatedHours ? (
                              <span className="tabular-nums font-medium">{t.estimatedHours}h</span>
                            ) : (
                              <span>—</span>
                            )}
                          </div>
                          {t.dueDate && (
                            <span className="tabular-nums">{formatCompactDate(t.dueDate)}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ) : view === "table" ? (
          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tasks table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Goal</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                    <th>Est.</th>
                    <th>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {data.tasks.map((t) => {
                    const assignee = t.assigneeId ? memberMap.get(t.assigneeId) : null;
                    return (
                      <tr key={t.id} onClick={() => setSelectedTaskId(t.id)} className="cursor-pointer">
                        <td>
                          <div className="flex items-center gap-1.5 font-medium">
                            {t.isBlocked && <AlertOctagon className="h-3.5 w-3.5 text-rose-500" />}
                            <span>{t.title}</span>
                          </div>
                        </td>
                        <td className="text-xs text-[var(--fg-muted)]">
                          {t.goalId ? goalMap.get(t.goalId) ?? "—" : "—"}
                        </td>
                        <td>
                          <Badge
                            tone={
                              STATUS_META[t.status].tone as
                                | "slate"
                                | "zinc"
                                | "indigo"
                                | "amber"
                                | "emerald"
                            }
                          >
                            {STATUS_META[t.status].label}
                          </Badge>
                        </td>
                        <td className="text-xs capitalize">{t.priority}</td>
                        <td>
                          {assignee ? (
                            <div className="flex items-center gap-1.5">
                              <Avatar name={assignee.name} color={assignee.avatarColor} size="xs" />
                              <span className="text-xs">{assignee.name}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--fg-subtle)]">Unassigned</span>
                          )}
                        </td>
                        <td className="text-xs tabular-nums">
                          {t.estimatedHours ? `${t.estimatedHours}h` : "—"}
                        </td>
                        <td className="text-xs tabular-nums text-[var(--fg-muted)]">
                          {formatCompactDate(t.dueDate)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ) : view === "list" ? (
          <Card className="divide-y divide-[var(--border)]">
            {data.tasks.map((t) => {
              const assignee = t.assigneeId ? memberMap.get(t.assigneeId) : null;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTaskId(t.id)}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[var(--surface-2)]/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={t.status === "completed"}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        patchTask(t.id, { status: e.target.checked ? "completed" : "todo" })
                      }
                      className="accent-emerald-500"
                    />
                    <span
                      className={cn(
                        "truncate text-[13px] font-medium",
                        t.status === "completed" && "line-through opacity-55"
                      )}
                    >
                      {t.title}
                    </span>
                    {t.isBlocked && (
                      <Badge tone="rose">Blocked</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {assignee && <Avatar name={assignee.name} color={assignee.avatarColor} size="xs" />}
                    <span className="text-xs tabular-nums text-[var(--fg-muted)]">
                      {formatCompactDate(t.dueDate)}
                    </span>
                  </div>
                </div>
              );
            })}
          </Card>
        ) : (
          <Card className="p-3 space-y-2">
            <div className="text-sm font-semibold px-1">{format(today, "MMMM yyyy")}</div>
            <div className="grid grid-cols-7 gap-1.5">
              {monthDays.map((day) => {
                const dayTasks = data.tasks.filter(
                  (t) => t.dueDate && isSameDay(new Date(t.dueDate), day)
                );
                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      "min-h-22 rounded-md border border-[var(--border)] p-1.5 space-y-1",
                      isSameDay(day, today) && "border-[var(--accent)] bg-[var(--accent-soft)]/30"
                    )}
                  >
                    <div className="text-[10px] font-semibold tabular-nums text-[var(--fg-muted)]">
                      {format(day, "d")}
                    </div>
                    {dayTasks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTaskId(t.id)}
                        className="block w-full truncate rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-left text-[10px] font-medium text-[var(--accent)] cursor-pointer"
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>

      {/* Task Detail Side Drawer */}
      {selectedTask && (
        <aside className="w-full lg:w-88 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--surface)] p-4 space-y-4 overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold leading-snug">{selectedTask.title}</h3>
            <div className="flex items-center gap-1">
              {canEdit && (
                <button
                  onClick={() => deleteTask(selectedTask.id)}
                  className="p-1 rounded hover:bg-rose-500/10 text-[var(--fg-muted)] hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={() => setSelectedTaskId(null)}
                className="text-xs text-[var(--fg-muted)] px-1.5 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          {selectedTask.isBlocked && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertOctagon className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{selectedTask.blockedReason}</span>
            </div>
          )}

          <Button size="sm" variant="outline" className="w-full" onClick={() => openOnCanvas(selectedTask)}>
            <LayoutGrid className="h-3.5 w-3.5 text-[var(--accent)]" />
            Open on canvas
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Status</Label>
              <Select
                value={selectedTask.status}
                disabled={!canEdit}
                onChange={(e) => patchTask(selectedTask.id, { status: e.target.value })}
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Assignee</Label>
              <Select
                value={selectedTask.assigneeId ?? ""}
                disabled={!canEdit}
                onChange={(e) =>
                  patchTask(selectedTask.id, { assigneeId: e.target.value || null })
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
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Estimated hours</Label>
              <Input
                type="number"
                min={0}
                step="0.5"
                defaultValue={selectedTask.estimatedHours ?? ""}
                disabled={!canEdit}
                onBlur={(e) =>
                  patchTask(selectedTask.id, {
                    estimatedHours: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </div>
            <div>
              <Label>Due date</Label>
              <Input
                type="date"
                value={selectedTask.dueDate ? selectedTask.dueDate.slice(0, 10) : ""}
                disabled={!canEdit}
                onChange={(e) =>
                  patchTask(selectedTask.id, { dueDate: e.target.value || null })
                }
              />
            </div>
          </div>

          {/* Checklist */}
          <div className="space-y-2">
            <Label>Checklist ({selectedChecklist.filter((c) => c.completed).length}/{selectedChecklist.length})</Label>
            {selectedChecklist.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={c.completed}
                    disabled={!canEdit}
                    onChange={(e) =>
                      patchTask(selectedTask.id, {
                        toggleChecklistItem: { id: c.id, completed: e.target.checked },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  <span className={cn("truncate", c.completed && "line-through opacity-55")}>
                    {c.title}
                  </span>
                </label>
                {canEdit && (
                  <button
                    onClick={() => patchTask(selectedTask.id, { deleteChecklistItemId: c.id })}
                    className="text-[var(--fg-subtle)] hover:text-rose-500 text-[10px] cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {canEdit && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!checklistDraft.trim()) return;
                  patchTask(selectedTask.id, { addChecklistItem: checklistDraft.trim() });
                  setChecklistDraft("");
                }}
                className="flex gap-1.5"
              >
                <Input
                  className="h-7.5 text-xs"
                  placeholder="Add checklist item..."
                  value={checklistDraft}
                  onChange={(e) => setChecklistDraft(e.target.value)}
                />
                <Button type="submit" size="sm" className="h-7.5">
                  Add
                </Button>
              </form>
            )}
          </div>

          {/* Dependencies */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
              <Link2 className="h-3.5 w-3.5" />
              Blocking Prerequisites
            </div>
            {data.taskDependencies
              .filter((d) => d.successorTaskId === selectedTask.id)
              .map((d) => {
                const pred = data.tasks.find((t) => t.id === d.predecessorTaskId);
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded border border-[var(--border)] px-2 py-1 text-xs"
                  >
                    <span className="truncate">{pred?.title ?? d.predecessorTaskId}</span>
                    {canEdit && (
                      <button
                        onClick={async () => {
                          await fetch(
                            `/api/projects/${data.project.id}/task-dependencies?id=${d.id}`,
                            { method: "DELETE" }
                          );
                          await refresh();
                        }}
                        className="text-rose-500 text-[10px] ml-2 cursor-pointer"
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
                  value={depPredId}
                  onChange={(e) => setDepPredId(e.target.value)}
                >
                  <option value="">Depends on task...</option>
                  {data.tasks
                    .filter((t) => t.id !== selectedTask.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </Select>
                <Button
                  size="sm"
                  className="h-7.5"
                  disabled={!depPredId}
                  onClick={() => addTaskDep(selectedTask.id)}
                >
                  Add
                </Button>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[var(--border)]">
            <CommentsThread entityType="task" entityId={selectedTask.id} />
          </div>
        </aside>
      )}

      {/* Create Task Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create task">
        <form onSubmit={createTask} className="space-y-3.5">
          <div>
            <Label>Title</Label>
            <Input
              autoFocus
              required
              placeholder="e.g. Implement checkout API"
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
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Parent goal</Label>
              <Select value={newGoalId} onChange={(e) => setNewGoalId(e.target.value)}>
                <option value="">No goal</option>
                {data.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Assignee</Label>
              <Select value={newAssigneeId} onChange={(e) => setNewAssigneeId(e.target.value)}>
                <option value="">Unassigned</option>
                {data.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </div>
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
              <Label>Est. hours</Label>
              <Input
                type="number"
                min={0}
                step="0.5"
                placeholder="8"
                value={newHours}
                onChange={(e) => setNewHours(e.target.value)}
              />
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
            <Button type="submit">Create task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
