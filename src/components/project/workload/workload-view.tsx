"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Users } from "lucide-react";
import {
  Avatar,
  Badge,
  Card,
  ProgressBar,
  Select,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { cn, formatCompactDate } from "@/lib/utils";
import type { MemberWorkload } from "@/lib/domain/workload";

export function WorkloadView({ projectId }: { projectId?: string }) {
  const { toast } = useToast();
  const [horizon, setHorizon] = useState<"weekly" | "monthly">("weekly");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<MemberWorkload[]>([]);
  const [unassigned, setUnassigned] = useState<MemberWorkload["tasks"]>([]);
  const [summary, setSummary] = useState<{
    totalEstimatedHours: number;
    totalCapacityHours: number;
    unestimatedTaskCount: number;
    overloadedCount: number;
    availableCount: number;
    averageUtilization: number;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ horizon });
      if (projectId) qs.set("projectId", projectId);
      const res = await fetch(`/api/workload?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setMembers(json.members ?? []);
        setUnassigned(json.unassignedTasks ?? []);
        setSummary(json.summary ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [horizon, projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function reassignTask(taskProjectId: string, taskId: string, newAssigneeId: string | null) {
    const res = await fetch(`/api/projects/${taskProjectId}/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assigneeId: newAssigneeId }),
    });
    if (!res.ok) {
      toast("Failed to reassign task", "error");
      return;
    }
    toast("Task reassigned & capacity updated", "success");
    await load();
  }

  const focusedMember = selectedUserId
    ? members.find((m) => m.userId === selectedUserId) ?? null
    : null;

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            {projectId ? "Project Workload & Capacity" : "Team Workload & Capacity"}
          </h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Calculated from estimated effort hours vs member capacity — unestimated tasks are tracked separately.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
          {(["weekly", "monthly"] as const).map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              className={cn(
                "rounded px-3 py-1 text-xs font-medium capitalize cursor-pointer",
                horizon === h
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              )}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="px-4 py-3">
            <div className="text-xs text-[var(--fg-muted)] flex items-center justify-between">
              Average Utilization <Users className="h-3.5 w-3.5" />
            </div>
            <div className="text-2xl font-semibold tabular-nums mt-1">
              {summary.averageUtilization}%
            </div>
            <div className="text-[11px] text-[var(--fg-subtle)] tabular-nums">
              {summary.totalEstimatedHours}h / {summary.totalCapacityHours}h capacity
            </div>
          </Card>
          <Card className="px-4 py-3">
            <div className="text-xs text-[var(--fg-muted)] flex items-center justify-between">
              Overloaded Members <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
            </div>
            <div className="text-2xl font-semibold tabular-nums mt-1 text-rose-600 dark:text-rose-400">
              {summary.overloadedCount}
            </div>
          </Card>
          <Card className="px-4 py-3">
            <div className="text-xs text-[var(--fg-muted)] flex items-center justify-between">
              Available Capacity <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <div className="text-2xl font-semibold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
              {summary.availableCount}
            </div>
          </Card>
          <Card className="px-4 py-3">
            <div className="text-xs text-[var(--fg-muted)] flex items-center justify-between">
              Unestimated Active <Clock className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <div className="text-2xl font-semibold tabular-nums mt-1">
              {summary.unestimatedTaskCount}
            </div>
            <div className="text-[11px] text-[var(--fg-subtle)]">Excluded from hours sum</div>
          </Card>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-[var(--fg-muted)]">
          Calculating team utilization...
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          {/* Member utilization list */}
          <div className="space-y-2.5">
            {members.map((m) => (
              <Card
                key={m.userId}
                onClick={() => setSelectedUserId(m.userId)}
                className={cn(
                  "p-4 space-y-2.5 cursor-pointer transition-colors hover:border-[var(--border-strong)]",
                  selectedUserId === m.userId && "border-[var(--accent)] ring-1 ring-[var(--accent)]/25"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={m.name} color={m.avatarColor} size="md" />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold">{m.name}</div>
                      <div className="text-[11px] text-[var(--fg-muted)] truncate">
                        {m.jobTitle} · {m.assignedProjectsCount} projects · {m.assignedGoalsCount} goals
                      </div>
                    </div>
                  </div>
                  <Badge
                    tone={
                      m.loadState === "overloaded"
                        ? "rose"
                        : m.loadState === "available"
                          ? "emerald"
                          : "indigo"
                    }
                  >
                    {m.loadState === "overloaded"
                      ? "Overloaded"
                      : m.loadState === "available"
                        ? "Available"
                        : "Optimal"}{" "}
                    · {m.utilizationPercent}%
                  </Badge>
                </div>

                <ProgressBar
                  value={Math.min(100, m.utilizationPercent)}
                  color={
                    m.loadState === "overloaded"
                      ? "#e11d48"
                      : m.loadState === "available"
                        ? "#10b981"
                        : "#4f46e5"
                  }
                  height="md"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--fg-muted)] tabular-nums">
                  <span>
                    <strong className="text-[var(--fg)]">{m.estimatedHours}h</strong> estimated /{" "}
                    {m.capacityHours}h capacity
                    {m.unestimatedTaskCount > 0 && (
                      <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                        (+{m.unestimatedTaskCount} unestimated)
                      </span>
                    )}
                  </span>
                  <span>
                    {m.inProgressTaskCount} active · {m.pendingTaskCount} pending ·{" "}
                    {m.completedTaskCount} done
                    {m.overdueTaskCount > 0 && (
                      <span className="ml-1.5 text-rose-500 font-medium">
                        {m.overdueTaskCount} overdue
                      </span>
                    )}
                  </span>
                </div>
              </Card>
            ))}
          </div>

          {/* Individual member breakdown & inline reassignment */}
          <div className="space-y-4">
            <Card className="p-4 space-y-3">
              <div className="text-xs font-semibold">
                {focusedMember ? `${focusedMember.name} — Assigned Tasks` : "Select a member to inspect & reassign"}
              </div>
              {focusedMember ? (
                focusedMember.tasks.length === 0 ? (
                  <p className="text-xs text-[var(--fg-muted)]">No tasks assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {focusedMember.tasks.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-md border border-[var(--border)] p-2.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium leading-snug">{t.title}</span>
                          <span className="tabular-nums text-[var(--fg-muted)] shrink-0">
                            {t.estimatedHours ? `${t.estimatedHours}h` : "Unest."}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[var(--fg-subtle)]">
                            {t.projectName} · Due {formatCompactDate(t.dueDate)}
                          </span>
                          <Select
                            className="h-6.5 w-36 text-[11px]"
                            value={focusedMember.userId}
                            onChange={(e) =>
                              reassignTask(t.projectId, t.id, e.target.value || null)
                            }
                          >
                            <option value="">Unassigned</option>
                            {members.map((opt) => (
                              <option key={opt.userId} value={opt.userId}>
                                → {opt.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <p className="text-xs text-[var(--fg-muted)]">
                  Click any member card on the left to inspect deadlines, effort, and reassign work inline.
                </p>
              )}
            </Card>

            {unassigned.length > 0 && (
              <Card className="p-4 space-y-2.5">
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Unassigned Active Tasks ({unassigned.length})
                </div>
                {unassigned.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] p-2 text-xs"
                  >
                    <span className="truncate font-medium">{t.title}</span>
                    <Select
                      className="h-6.5 w-34 text-[11px]"
                      value=""
                      onChange={(e) =>
                        e.target.value && reassignTask(t.projectId, t.id, e.target.value)
                      }
                    >
                      <option value="">Assign...</option>
                      {members.map((opt) => (
                        <option key={opt.userId} value={opt.userId}>
                          {opt.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
