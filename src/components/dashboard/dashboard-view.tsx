"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, isToday, isYesterday } from "date-fns";
import {
  AlertTriangle,
  AlertOctagon,
  Clock,
  UserX,
  ArrowUpRight,
  GitBranch,
  CheckSquare,
  FolderKanban,
  LayoutGrid,
  List,
  Columns3,
  Plus,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import {
  StudioAvatar,
  StudioBadge,
  StudioButton,
  StudioEmptyState,
  StudioPanel,
  StudioProgress,
  StudioSelect,
  StatusPill,
} from "@/components/ui/studio";
import { useUIStore } from "@/store/ui-store";
import {
  PRIORITY_META,
  STATUS_META,
  cn,
  formatRelativeTime,
  formatShortDate,
  isOverdue,
} from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

export interface DashboardProject {
  id: string;
  name: string;
  description: string;
  coverColor: string;
  status: string;
  priority: string;
  category: string;
  computedProgress: number;
  targetDate: string | null;
  updatedAt: string;
  goalCount: number;
  taskCount: number;
  completedTaskCount: number;
  boardCount: number;
  overdueGoals: number;
  owner: { id: string; name: string; avatarColor: string } | null;
  collaborators: Array<{ userId: string; name: string; avatarColor: string }>;
}

export interface DashboardActivity {
  id: string;
  action: string;
  entityType: string;
  entityTitle: string | null;
  projectId: string | null;
  createdAt: string;
  actorName: string | null;
  actorColor: string | null;
}

export interface AttentionItem {
  id: string;
  kind: "goal" | "task";
  category: "overdue" | "blocked" | "due_soon" | "unassigned";
  title: string;
  reason: string | null;
  projectId: string;
  projectName: string;
  projectColor: string;
  status: string;
  priority: string;
  dueDate: string | null;
  href: string;
}

export function DashboardView({
  mode = "projects",
  title = "Workspace",
  subtitle = "Focus on what needs attention and track progress across every active project.",
  userName,
  projects,
  attentionItems = [],
  activities = [],
  stats,
  workspaceId,
}: {
  mode?: "dashboard" | "projects";
  title?: string;
  subtitle?: string;
  userName?: string;
  projects: DashboardProject[];
  attentionItems?: AttentionItem[];
  activities?: DashboardActivity[];
  stats: {
    activeCount: number;
    completedCount: number;
    overdueCount?: number;
    blockedCount?: number;
    dueSoonCount?: number;
    overdueGoalsCount?: number;
    upcomingDeadlinesCount?: number;
  };
  workspaceId: string;
}) {
  const { setCreateProjectOpen } = useUIStore();
  const { toast } = useToast();
  const router = useRouter();
  const [attentionTab, setAttentionTab] = useState<
    "all" | "overdue" | "blocked" | "due_soon" | "unassigned"
  >("all");
  const [projectView, setProjectView] = useState<"grid" | "list" | "kanban">("grid");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"updated" | "deadline" | "progress" | "name">("updated");
  const [seeding, setSeeding] = useState(false);

  const overdueVal = stats.overdueCount ?? stats.overdueGoalsCount ?? 0;
  const blockedVal = stats.blockedCount ?? 0;
  const dueSoonVal = stats.dueSoonCount ?? stats.upcomingDeadlinesCount ?? 0;

  const owners = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.owner) map.set(p.owner.id, p.owner.name);
    }
    return Array.from(map.entries());
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return projects
      .filter((p) => (statusFilter === "all" ? true : p.status === statusFilter))
      .filter((p) => (priorityFilter === "all" ? true : p.priority === priorityFilter))
      .filter((p) => (ownerFilter === "all" ? true : p.owner?.id === ownerFilter))
      .sort((a, b) => {
        if (sortBy === "name") return a.name.localeCompare(b.name);
        if (sortBy === "progress") return b.computedProgress - a.computedProgress;
        if (sortBy === "deadline") {
          const ta = a.targetDate ? new Date(a.targetDate).getTime() : Number.MAX_SAFE_INTEGER;
          const tb = b.targetDate ? new Date(b.targetDate).getTime() : Number.MAX_SAFE_INTEGER;
          return ta - tb;
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [projects, statusFilter, priorityFilter, ownerFilter, sortBy]);

  const filteredAttention = useMemo(() => {
    if (attentionTab === "all") return attentionItems;
    return attentionItems.filter((i) => i.category === attentionTab);
  }, [attentionItems, attentionTab]);

  const groupedActivity = useMemo(() => {
    const groups: Array<{ label: string; items: DashboardActivity[] }> = [];
    for (const a of activities) {
      const d = new Date(a.createdAt);
      const label = isToday(d)
        ? "Today"
        : isYesterday(d)
          ? "Yesterday"
          : format(d, "MMM d, yyyy");
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(a);
      else groups.push({ label, items: [a] });
    }
    return groups;
  }, [activities]);

  async function seedSample() {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Could not create sample project", "error");
        return;
      }
      toast("Sample E-Commerce project created in PostgreSQL", "success");
      router.push(`/projects/${data.projectId}/canvas`);
      router.refresh();
    } finally {
      setSeeding(false);
    }
  }

  const categoryMeta = (cat: AttentionItem["category"]) => {
    switch (cat) {
      case "overdue":
        return { label: "Overdue", tone: "red" as const, icon: AlertTriangle };
      case "blocked":
        return { label: "Blocked", tone: "red" as const, icon: AlertOctagon };
      case "due_soon":
        return { label: "Due soon", tone: "amber" as const, icon: Clock };
      case "unassigned":
        return { label: "Unassigned", tone: "violet" as const, icon: UserX };
    }
  };

  if (mode === "dashboard") {
    const firstName = userName?.split(" ")[0] ?? "";
    const todayStr = format(new Date(), "EEEE, MMM d");

    return (
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* Asymmetric Header (no duplicate New Project button — lives in topbar) */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--st-border)] pb-5">
          <div>
            <div className="text-[12px] font-medium uppercase tracking-wider text-[var(--st-fg-subtle)]">
              {todayStr}
            </div>
            <h1 className="font-display mt-1 text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight text-[var(--st-fg)]">
              {firstName ? `Good to see you, ${firstName}` : "Workspace Overview"}
            </h1>
            <p className="mt-1 text-[13px] text-[var(--st-fg-muted)]">
              {attentionItems.length > 0
                ? `${attentionItems.length} ${attentionItems.length === 1 ? "item needs" : "items need"} your attention across ${stats.activeCount} active ${stats.activeCount === 1 ? "project" : "projects"}.`
                : `All clear across ${stats.activeCount} active ${stats.activeCount === 1 ? "project" : "projects"}.`}
            </p>
          </div>
          {projects.length === 0 && (
            <StudioButton variant="outline" onClick={seedSample} disabled={seeding}>
              <Sparkles className="h-3.5 w-3.5 text-[var(--st-accent)]" />
              {seeding ? "Loading..." : "Load sample project"}
            </StudioButton>
          )}
        </div>

        {/* Compact single hairline-divided metrics strip (NOT 4 identical cards) */}
        <StudioPanel className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--st-border)] overflow-hidden">
          {[
            { label: "Active projects", value: stats.activeCount, color: "text-[var(--st-fg)]" },
            { label: "Completed", value: stats.completedCount, color: "text-[var(--st-green)]" },
            {
              label: "Overdue",
              value: overdueVal,
              color: overdueVal > 0 ? "text-[var(--st-red)]" : "text-[var(--st-fg)]",
            },
            {
              label: "Blocked",
              value: blockedVal,
              color: blockedVal > 0 ? "text-[var(--st-red)]" : "text-[var(--st-fg)]",
            },
            {
              label: "Due within 7d",
              value: dueSoonVal,
              color: dueSoonVal > 0 ? "text-[var(--st-amber)]" : "text-[var(--st-fg)]",
            },
          ].map((m) => (
            <div key={m.label} className="px-4 py-3.5">
              <div className="text-[12px] font-medium text-[var(--st-fg-muted)]">{m.label}</div>
              <div
                className={cn(
                  "font-display mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums",
                  m.color
                )}
              >
                {m.value}
              </div>
            </div>
          ))}
        </StudioPanel>

        {/* Asymmetric Primary + Narrow Timeline Rail */}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] items-start">
          {/* Primary Column */}
          <div className="min-w-0 space-y-6">
            {/* HERO: Needs Attention */}
            <StudioPanel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--st-border)] px-5 py-3.5">
                <div>
                  <h2 className="font-display text-[16px] font-semibold text-[var(--st-fg)]">
                    Needs attention
                  </h2>
                  <p className="text-[12px] text-[var(--st-fg-muted)]">
                    Real overdue, blocked, upcoming, and unassigned work from your projects.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-[6px] bg-[var(--st-surface-2)] p-0.5">
                  {(
                    [
                      { id: "all", label: "All", count: attentionItems.length },
                      {
                        id: "overdue",
                        label: "Overdue",
                        count: attentionItems.filter((i) => i.category === "overdue").length,
                      },
                      {
                        id: "blocked",
                        label: "Blocked",
                        count: attentionItems.filter((i) => i.category === "blocked").length,
                      },
                      {
                        id: "due_soon",
                        label: "Due soon",
                        count: attentionItems.filter((i) => i.category === "due_soon").length,
                      },
                      {
                        id: "unassigned",
                        label: "Unassigned",
                        count: attentionItems.filter((i) => i.category === "unassigned").length,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAttentionTab(t.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[12px] font-medium transition-colors duration-150 cursor-pointer",
                        attentionTab === t.id
                          ? "bg-[var(--st-surface)] text-[var(--st-fg)] border border-[var(--st-border)]"
                          : "text-[var(--st-fg-muted)] hover:text-[var(--st-fg)] border border-transparent"
                      )}
                    >
                      <span>{t.label}</span>
                      <span className="tabular-nums text-[11px] opacity-75">{t.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {filteredAttention.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                  <CheckCircle2 className="h-5 w-5 text-[var(--st-green)] mb-2" />
                  <p className="text-[13px] font-medium text-[var(--st-fg)]">
                    Nothing urgent in this filter
                  </p>
                  <p className="text-[12px] text-[var(--st-fg-muted)] mt-0.5">
                    Every tracked goal and task here is on schedule and assigned.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--st-border)]">
                  {filteredAttention.slice(0, 8).map((item) => {
                    const meta = categoryMeta(item.category);
                    const CatIcon = meta.icon;
                    return (
                      <Link
                        key={`${item.kind}-${item.id}`}
                        href={item.href}
                        className="group flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors duration-150 hover:bg-[var(--st-surface-2)]/70"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <StudioBadge tone={meta.tone} className="mt-0.5 shrink-0">
                            <CatIcon className="h-3 w-3" />
                            {meta.label}
                          </StudioBadge>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="truncate text-[13px] font-semibold text-[var(--st-fg)] group-hover:text-[var(--st-accent)] transition-colors">
                                {item.title}
                              </span>
                              <span className="shrink-0 rounded-[4px] border border-[var(--st-border)] bg-[var(--st-page)] px-1.5 py-0 text-[10px] font-medium uppercase tracking-wide text-[var(--st-fg-muted)]">
                                {item.kind}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--st-fg-muted)]">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: item.projectColor }}
                                />
                                {item.projectName}
                              </span>
                              {item.reason && (
                                <span className="truncate max-w-sm text-[var(--st-red)]">
                                  · {item.reason}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[12px] tabular-nums text-[var(--st-fg-muted)]">
                            {item.dueDate ? formatShortDate(item.dueDate) : "No date"}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--st-fg-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--st-accent)]" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </StudioPanel>

            {/* Project Progress Ledger */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[16px] font-semibold text-[var(--st-fg)]">
                  Project progress
                </h2>
                <Link
                  href="/projects"
                  className="text-[12px] font-medium text-[var(--st-accent)] hover:underline"
                >
                  View all projects →
                </Link>
              </div>

              {projects.length === 0 ? (
                <StudioEmptyState
                  icon={<FolderKanban className="h-5 w-5" />}
                  title="No projects yet"
                  description="Create your first project or load a sample E-Commerce platform to explore boards, nested goals, and dependencies."
                  action={
                    <div className="flex items-center gap-2">
                      <StudioButton variant="outline" onClick={seedSample} disabled={seeding}>
                        <Sparkles className="h-3.5 w-3.5" />
                        {seeding ? "Seeding..." : "Load sample project"}
                      </StudioButton>
                      <StudioButton onClick={() => setCreateProjectOpen(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        Create project
                      </StudioButton>
                    </div>
                  }
                />
              ) : (
                <StudioPanel className="divide-y divide-[var(--st-border)] overflow-hidden">
                  {projects.slice(0, 6).map((p) => {
                    const overdue = isOverdue(p.targetDate, p.status);
                    return (
                      <div
                        key={p.id}
                        className="group flex flex-col gap-3 px-5 py-4 transition-colors duration-150 hover:bg-[var(--st-surface-2)]/50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span
                            className="mt-1 h-9 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: p.coverColor }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/projects/${p.id}/canvas`}
                                className="truncate text-[14px] font-semibold text-[var(--st-fg)] hover:text-[var(--st-accent)]"
                              >
                                {p.name}
                              </Link>
                              <StatusPill status={p.status} />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--st-fg-muted)] tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <GitBranch className="h-3 w-3" /> {p.goalCount} goals
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <CheckSquare className="h-3 w-3" /> {p.completedTaskCount}/{p.taskCount} tasks
                              </span>
                              <span>
                                {p.boardCount} {p.boardCount === 1 ? "board" : "boards"}
                              </span>
                              <span className={overdue ? "text-[var(--st-red)] font-medium" : ""}>
                                Due {p.targetDate ? formatShortDate(p.targetDate) : "—"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0 sm:w-64">
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between text-[12px]">
                              <span className="text-[var(--st-fg-muted)]">Completion</span>
                              <span className="font-semibold tabular-nums text-[var(--st-fg)]">
                                {p.computedProgress}%
                              </span>
                            </div>
                            <StudioProgress value={p.computedProgress} color={p.coverColor} />
                          </div>
                          <div className="flex -space-x-1.5 shrink-0">
                            {p.owner && (
                              <StudioAvatar name={p.owner.name} color={p.owner.avatarColor} size="xs" />
                            )}
                            {p.collaborators
                              .filter((c) => c.userId !== p.owner?.id)
                              .slice(0, 2)
                              .map((c) => (
                                <StudioAvatar
                                  key={c.userId}
                                  name={c.name}
                                  color={c.avatarColor}
                                  size="xs"
                                />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </StudioPanel>
              )}
            </div>
          </div>

          {/* Narrow Activity Timeline Rail */}
          <aside className="space-y-3">
            <h2 className="font-display text-[16px] font-semibold text-[var(--st-fg)]">
              Activity timeline
            </h2>
            <StudioPanel className="p-4">
              {groupedActivity.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-[var(--st-fg-muted)]">
                  Recent updates will appear here as your team works.
                </p>
              ) : (
                <div className="space-y-5">
                  {groupedActivity.map((group) => (
                    <div key={group.label} className="space-y-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                        {group.label}
                      </div>
                      <div className="relative space-y-3 pl-5 before:absolute before:left-[7px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-[var(--st-border)]">
                        {group.items.map((a) => (
                          <div key={a.id} className="relative text-[12px] leading-snug">
                            <span
                              aria-hidden="true"
                              className="absolute -left-[17px] top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--st-surface)]"
                              style={{ backgroundColor: a.actorColor ?? "var(--st-fg-subtle)" }}
                            />
                            <div>
                              <span className="font-semibold text-[var(--st-fg)]">
                                {a.actorName ?? "System"}
                              </span>{" "}
                              <span className="text-[var(--st-fg-muted)]">
                                {a.action.replaceAll("_", " ")}
                              </span>{" "}
                              {a.entityTitle && (
                                <span className="font-medium text-[var(--st-fg)]">
                                  &ldquo;{a.entityTitle}&rdquo;
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--st-fg-subtle)] tabular-nums">
                              {formatRelativeTime(a.createdAt)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </StudioPanel>
          </aside>
        </div>
      </div>
    );
  }

  /* ── Projects Directory View (/projects & /shared) ─────────────────────── */
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--st-border)] pb-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight leading-tight text-[var(--st-fg)]">
            {title}
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--st-fg-muted)]">{subtitle}</p>
        </div>
        <div className="inline-flex items-center rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] p-0.5">
          {(
            [
              { id: "grid", icon: LayoutGrid, label: "Grid" },
              { id: "list", icon: List, label: "List" },
              { id: "kanban", icon: Columns3, label: "Kanban" },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setProjectView(opt.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 cursor-pointer",
                  projectView === opt.id
                    ? "bg-[var(--st-surface-2)] text-[var(--st-fg)]"
                    : "text-[var(--st-fg-muted)] hover:text-[var(--st-fg)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <StudioSelect
          aria-label="Filter by status"
          className="w-34 h-8 text-[12px]"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
        </StudioSelect>
        <StudioSelect
          aria-label="Filter by priority"
          className="w-32 h-8 text-[12px]"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        >
          <option value="all">All priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </StudioSelect>
        {owners.length > 0 && (
          <StudioSelect
            aria-label="Filter by owner"
            className="w-36 h-8 text-[12px]"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
          >
            <option value="all">All owners</option>
            {owners.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </StudioSelect>
        )}
        <StudioSelect
          aria-label="Sort projects"
          className="w-34 h-8 text-[12px]"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
        >
          <option value="updated">Last updated</option>
          <option value="deadline">Deadline</option>
          <option value="progress">Progress</option>
          <option value="name">Name</option>
        </StudioSelect>
      </div>

      {filteredProjects.length === 0 ? (
        <StudioEmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title={projects.length === 0 ? "No projects yet" : "No projects match these filters"}
          description={
            projects.length === 0
              ? "Create a project to start planning visually with nested goals and real-time boards."
              : "Try clearing one of your filters."
          }
          action={
            projects.length === 0 && (
              <StudioButton onClick={() => setCreateProjectOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Create project
              </StudioButton>
            )
          }
        />
      ) : projectView === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((p) => {
            const overdue = isOverdue(p.targetDate, p.status);
            return (
              <Link
                key={p.id}
                href={`/projects/${p.id}/canvas`}
                className="group flex flex-col overflow-hidden rounded-[10px] border border-[var(--st-border)] bg-[var(--st-surface)] transition-colors duration-150 hover:border-[var(--st-border-strong)]"
              >
                <div className="h-2.5 w-full" style={{ backgroundColor: p.coverColor }} />
                <div className="flex flex-1 flex-col justify-between p-4 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-[17px] font-semibold leading-snug text-[var(--st-fg)] group-hover:text-[var(--st-accent)] transition-colors">
                        {p.name}
                      </h3>
                      <StatusPill status={p.status} />
                    </div>
                    <p className="line-clamp-2 text-[13px] text-[var(--st-fg-muted)]">
                      {p.description || "No description provided."}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[12px] tabular-nums">
                        <span className="text-[var(--st-fg-muted)]">
                          {p.goalCount} goals · {p.completedTaskCount}/{p.taskCount} tasks ·{" "}
                          {p.boardCount} boards
                        </span>
                        <span className="font-semibold text-[var(--st-fg)]">
                          {p.computedProgress}%
                        </span>
                      </div>
                      <StudioProgress value={p.computedProgress} color={p.coverColor} />
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--st-border)] pt-2.5">
                      <div className="flex -space-x-1.5">
                        {p.owner && (
                          <StudioAvatar name={p.owner.name} color={p.owner.avatarColor} size="xs" />
                        )}
                        {p.collaborators
                          .filter((c) => c.userId !== p.owner?.id)
                          .slice(0, 3)
                          .map((c) => (
                            <StudioAvatar
                              key={c.userId}
                              name={c.name}
                              color={c.avatarColor}
                              size="xs"
                            />
                          ))}
                      </div>
                      <span
                        className={cn(
                          "text-[12px] font-medium tabular-nums",
                          overdue ? "text-[var(--st-red)]" : "text-[var(--st-fg-muted)]"
                        )}
                      >
                        {p.targetDate ? formatShortDate(p.targetDate) : "No deadline"}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : projectView === "list" ? (
        <StudioPanel className="overflow-hidden">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Projects table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Owner</th>
                  <th>Progress</th>
                  <th>Deadline</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        href={`/projects/${p.id}/canvas`}
                        className="flex items-center gap-2.5 font-medium text-[var(--st-fg)] hover:text-[var(--st-accent)]"
                      >
                        <span
                          className="h-3 w-1 rounded-full shrink-0"
                          style={{ backgroundColor: p.coverColor }}
                        />
                        <span className="truncate max-w-64">{p.name}</span>
                      </Link>
                    </td>
                    <td>
                      <StatusPill status={p.status} />
                    </td>
                    <td className="text-[12px] capitalize text-[var(--st-fg-muted)]">
                      {PRIORITY_META[p.priority as keyof typeof PRIORITY_META]?.label ?? p.priority}
                    </td>
                    <td>
                      {p.owner && (
                        <div className="flex items-center gap-1.5">
                          <StudioAvatar name={p.owner.name} color={p.owner.avatarColor} size="xs" />
                          <span className="text-[12px]">{p.owner.name}</span>
                        </div>
                      )}
                    </td>
                    <td className="w-36">
                      <div className="flex items-center gap-2">
                        <StudioProgress value={p.computedProgress} color={p.coverColor} />
                        <span className="w-8 text-right text-[12px] font-medium tabular-nums">
                          {p.computedProgress}%
                        </span>
                      </div>
                    </td>
                    <td className="text-[12px] tabular-nums text-[var(--st-fg-muted)]">
                      {p.targetDate ? formatShortDate(p.targetDate) : "—"}
                    </td>
                    <td className="text-[12px] text-[var(--st-fg-muted)]">
                      {formatRelativeTime(p.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </StudioPanel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {(["planning", "active", "on_hold", "completed"] as const).map((col) => {
            const colProjects = filteredProjects.filter((p) => p.status === col);
            return (
              <div
                key={col}
                className="rounded-[10px] border border-[var(--st-border)] bg-[var(--st-surface-2)]/70 p-2.5 space-y-2 min-h-64"
              >
                <div className="flex items-center justify-between px-1.5 py-1">
                  <span className="text-[12px] font-semibold text-[var(--st-fg)]">
                    {STATUS_META[col].label}
                  </span>
                  <span className="text-[11px] font-medium tabular-nums text-[var(--st-fg-muted)]">
                    {colProjects.length}
                  </span>
                </div>
                {colProjects.map((p) => (
                  <Link
                    key={p.id}
                    href={`/projects/${p.id}/canvas`}
                    className="block rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] p-2.5 space-y-2 transition-colors hover:border-[var(--st-accent)]"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-1 rounded-full shrink-0"
                        style={{ backgroundColor: p.coverColor }}
                      />
                      <span className="truncate text-[13px] font-semibold text-[var(--st-fg)]">
                        {p.name}
                      </span>
                    </div>
                    <StudioProgress value={p.computedProgress} color={p.coverColor} />
                    <div className="flex items-center justify-between text-[11px] text-[var(--st-fg-muted)] tabular-nums">
                      <span>{p.computedProgress}%</span>
                      <span>{p.targetDate ? formatShortDate(p.targetDate) : "—"}</span>
                    </div>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
