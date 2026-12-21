"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  GitBranch,
  CheckSquare,
  CalendarRange,
  FileText,
  Activity,
  Gauge,
  Compass,
  Wifi,
  WifiOff,
  UserPlus,
} from "lucide-react";
import { useProject } from "./project-context";
import { ProjectInviteDialog } from "./project-invite-dialog";
import { Avatar, Badge, Button, ProgressBar } from "@/components/ui/primitives";
import { STATUS_META, cn } from "@/lib/utils";

export function ProjectShell({ children }: { children: React.ReactNode }) {
  const { data, connected, otherPresence, canEdit } = useProject();
  const [inviteOpen, setInviteOpen] = useState(false);
  const pathname = usePathname();
  const base = `/projects/${data.project.id}`;
  const isCanvas = pathname.startsWith(`${base}/canvas`);

  const tabs = [
    { href: base, label: "Overview", icon: Compass, exact: true },
    { href: `${base}/canvas`, label: "Canvas", icon: LayoutGrid },
    { href: `${base}/goals`, label: "Goals", icon: GitBranch, count: data.goals.length },
    { href: `${base}/tasks`, label: "Tasks", icon: CheckSquare, count: data.tasks.length },
    { href: `${base}/timeline`, label: "Timeline", icon: CalendarRange },
    { href: `${base}/workload`, label: "Workload", icon: Gauge },
    { href: `${base}/documents`, label: "Documents", icon: FileText },
    { href: `${base}/activity`, label: "Activity", icon: Activity },
  ];

  const uniqueOnline = Array.from(
    new Map(otherPresence.map((p) => [p.userId, p])).values()
  );

  return (
    <div className={cn("flex flex-col", isCanvas ? "h-full" : "min-h-full")}>
      {/* Compact project header */}
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-4 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-sm"
              style={{ backgroundColor: data.project.coverColor }}
            />
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--fg)]">
              {data.project.name}
            </h1>
            <Badge tone="indigo">
              {STATUS_META[data.project.status as keyof typeof STATUS_META]?.label ??
                data.project.status}
            </Badge>
            <div className="hidden md:flex items-center gap-2 ml-2 w-28">
              <ProgressBar
                value={data.project.computedProgress}
                color={data.project.coverColor}
                height="xs"
              />
              <span className="text-[11px] font-semibold tabular-nums text-[var(--fg-muted)]">
                {data.project.computedProgress}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live presence indicator */}
            {uniqueOnline.length > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="flex -space-x-1.5">
                  {uniqueOnline.slice(0, 4).map((p) => (
                    <Avatar
                      key={p.userId}
                      name={p.userName}
                      color={p.avatarColor}
                      size="xs"
                      className="ring-2 ring-emerald-500/70"
                    />
                  ))}
                </div>
                <span className="hidden sm:inline text-[11px] text-[var(--fg-muted)]">
                  {uniqueOnline.length} live
                </span>
              </div>
            )}
            {canEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setInviteOpen(true)}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <UserPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">Invite</span>
              </Button>
            )}
            <span
              title={connected ? "Real-time sync connected" : "Reconnecting real-time sync..."}
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-medium",
                connected ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"
              )}
            >
              {connected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{connected ? "Live" : "Syncing"}</span>
            </span>
          </div>
        </div>

        {/* Workspace Tabs */}
        <nav
          aria-label="Project views"
          className="mt-2.5 flex items-center gap-0.5 overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.exact
              ? pathname === tab.href
              : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "relative inline-flex items-center gap-1.5 border-b-2 px-2.5 pb-2 pt-1 text-[12.5px] font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border-[var(--accent)] text-[var(--fg)]"
                    : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span className="rounded-full bg-[var(--surface-2)] px-1.5 py-0 text-[10px] font-medium text-[var(--fg-muted)] tabular-nums">
                    {tab.count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className={cn("min-h-0 flex-1", isCanvas ? "overflow-hidden" : "")}>
        {children}
      </div>
      <ProjectInviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
