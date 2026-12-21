"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  LayoutGrid,
  GitBranch,
  CheckSquare,
  Flag,
  ArrowRight,
  AlertOctagon,
  Clock,
  UserPlus,
} from "lucide-react";
import { Avatar, Badge, Button, Card, ProgressBar } from "@/components/ui/primitives";
import { useProject } from "./project-context";
import { ProjectInviteDialog } from "./project-invite-dialog";
import { STATUS_META, formatShortDate, isOverdue } from "@/lib/utils";

export function OverviewView() {
  const { data, canEdit } = useProject();
  const [inviteOpen, setInviteOpen] = useState(false);
  const base = `/projects/${data.project.id}`;
  const completedTasks = data.tasks.filter((t) => t.status === "completed").length;
  const blockedCount =
    data.tasks.filter((t) => t.isBlocked).length +
    data.goals.filter((g) => g.isBlocked).length;
  const overdueGoals = data.goals.filter((g) => isOverdue(g.dueDate, g.status));

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold tracking-tight">{data.project.name}</h2>
          <p className="text-[13px] text-[var(--fg-muted)]">
            {data.project.description || "Plan visually, nest objectives, and execute together."}
          </p>
        </div>
        <Link
          href={`${base}/canvas`}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)] transition-colors"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          Open visual canvas
        </Link>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 space-y-1.5">
          <div className="text-xs text-[var(--fg-muted)]">Overall Progress</div>
          <div className="text-2xl font-semibold tabular-nums">
            {data.project.computedProgress}%
          </div>
          <ProgressBar value={data.project.computedProgress} color={data.project.coverColor} />
        </Card>
        <Card className="p-4 space-y-1">
          <div className="text-xs text-[var(--fg-muted)] flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 text-[var(--accent)]" /> Goals
          </div>
          <div className="text-2xl font-semibold tabular-nums">{data.goals.length}</div>
          <div className="text-[11px] text-[var(--fg-subtle)]">
            {data.goals.filter((g) => g.status === "completed").length} completed
          </div>
        </Card>
        <Card className="p-4 space-y-1">
          <div className="text-xs text-[var(--fg-muted)] flex items-center gap-1.5">
            <CheckSquare className="h-3.5 w-3.5 text-emerald-500" /> Tasks
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {completedTasks}/{data.tasks.length}
          </div>
          <div className="text-[11px] text-[var(--fg-subtle)]">Completed tasks</div>
        </Card>
        <Card className="p-4 space-y-1">
          <div className="text-xs text-[var(--fg-muted)] flex items-center gap-1.5">
            <AlertOctagon className="h-3.5 w-3.5 text-rose-500" /> Blocked / Overdue
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {blockedCount + overdueGoals.length}
          </div>
          <div className="text-[11px] text-[var(--fg-subtle)]">
            {blockedCount} blocked · {overdueGoals.length} overdue goals
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Canvas Boards */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              Canvas Boards ({data.boards.length})
            </h3>
            <Link href={`${base}/canvas`} className="text-xs text-[var(--accent)] hover:underline">
              Open workspace →
            </Link>
          </div>
          <div className="space-y-2">
            {data.boards.map((b) => (
              <Link
                key={b.id}
                href={`${base}/canvas?boardId=${b.id}`}
                className="flex items-center justify-between rounded-md border border-[var(--border)] px-3 py-2.5 hover:border-[var(--accent)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium truncate">{b.name}</div>
                  {b.description && (
                    <div className="text-[11px] text-[var(--fg-muted)] truncate">{b.description}</div>
                  )}
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--fg-subtle)] shrink-0" />
              </Link>
            ))}
          </div>
        </Card>

        {/* Milestones */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              Milestones ({data.milestones.length})
            </h3>
            <Link href={`${base}/timeline`} className="text-xs text-[var(--accent)] hover:underline">
              View timeline →
            </Link>
          </div>
          {data.milestones.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] py-4">No milestones added yet.</p>
          ) : (
            <div className="space-y-2">
              {data.milestones.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Flag className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">{m.title}</div>
                      <div className="text-[11px] text-[var(--fg-muted)] inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {formatShortDate(m.targetDate)}
                      </div>
                    </div>
                  </div>
                  <Badge tone={STATUS_META[m.status].tone as "slate" | "indigo" | "emerald" | "rose"}>
                    {STATUS_META[m.status].label}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Team */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            Project Collaborators ({data.members.length})
          </h3>
          {canEdit && (
            <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
              Invite / Add
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {data.members.map((m) => (
            <div
              key={m.userId}
              className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)]/50 pl-1 pr-3 py-1"
            >
              <Avatar name={m.name} color={m.avatarColor} size="xs" />
              <span className="text-xs font-medium">{m.name}</span>
              <span className="text-[10px] text-[var(--fg-muted)] capitalize">
                {m.role.replace("_", " ")}
              </span>
            </div>
          ))}
        </div>
      </Card>
      <ProjectInviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
