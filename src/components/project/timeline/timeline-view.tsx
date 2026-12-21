"use client";

import React, { useMemo, useState } from "react";
import { addDays, differenceInDays, format } from "date-fns";
import { Flag, GitBranch, CheckSquare, AlertOctagon } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import { useProject } from "../project-context";
import { useToast } from "@/components/ui/toast";
import { cn, isOverdue } from "@/lib/utils";

type Zoom = "day" | "week" | "month" | "quarter";

interface TimelineRow {
  id: string;
  entityType: "goal" | "task" | "milestone";
  title: string;
  depth: number;
  start: Date;
  end: Date;
  progress: number;
  status: string;
  isBlocked: boolean;
}

export function TimelineView() {
  const { data, refresh, canEdit } = useProject();
  const { toast } = useToast();
  const [zoom, setZoom] = useState<Zoom>("week");
  const [dragging, setDragging] = useState<{
    id: string;
    entityType: "goal" | "task";
    mode: "move" | "resize-end";
    startX: number;
    origStart: Date;
    origEnd: Date;
    deltaDays: number;
  } | null>(null);

  const dayWidth =
    zoom === "day" ? 44 : zoom === "week" ? 24 : zoom === "month" ? 12 : 6;

  const rows = useMemo<TimelineRow[]>(() => {
    const out: TimelineRow[] = [];
    const now = new Date();
    const fallbackEnd = addDays(now, 10);

    const childrenMap = new Map<string | null, typeof data.goals>();
    for (const g of data.goals) {
      const k = g.parentGoalId ?? null;
      const list = childrenMap.get(k) ?? [];
      list.push(g);
      childrenMap.set(k, list);
    }

    function walkGoals(parentId: string | null, depth: number) {
      for (const g of childrenMap.get(parentId) ?? []) {
        const s = g.startDate ? new Date(g.startDate) : now;
        const e = g.dueDate ? new Date(g.dueDate) : addDays(s, 14);
        out.push({
          id: g.id,
          entityType: "goal",
          title: g.title,
          depth,
          start: s,
          end: e < s ? addDays(s, 1) : e,
          progress: g.computedProgress,
          status: g.status,
          isBlocked: g.isBlocked,
        });
        for (const t of data.tasks.filter((x) => x.goalId === g.id)) {
          const ts = t.startDate ? new Date(t.startDate) : s;
          const te = t.dueDate ? new Date(t.dueDate) : addDays(ts, 7);
          out.push({
            id: t.id,
            entityType: "task",
            title: t.title,
            depth: depth + 1,
            start: ts,
            end: te < ts ? addDays(ts, 1) : te,
            progress: t.status === "completed" ? 100 : t.status === "in_progress" ? 50 : 0,
            status: t.status,
            isBlocked: t.isBlocked,
          });
        }
        walkGoals(g.id, depth + 1);
      }
    }

    walkGoals(null, 0);

    // Unlinked tasks
    for (const t of data.tasks.filter((x) => !x.goalId)) {
      const ts = t.startDate ? new Date(t.startDate) : now;
      const te = t.dueDate ? new Date(t.dueDate) : fallbackEnd;
      out.push({
        id: t.id,
        entityType: "task",
        title: t.title,
        depth: 0,
        start: ts,
        end: te < ts ? addDays(ts, 1) : te,
        progress: t.status === "completed" ? 100 : t.status === "in_progress" ? 50 : 0,
        status: t.status,
        isBlocked: t.isBlocked,
      });
    }

    for (const m of data.milestones) {
      const d = m.targetDate ? new Date(m.targetDate) : addDays(now, 21);
      out.push({
        id: m.id,
        entityType: "milestone",
        title: m.title,
        depth: 0,
        start: d,
        end: d,
        progress: m.status === "completed" ? 100 : 0,
        status: m.status,
        isBlocked: false,
      });
    }

    return out;
  }, [data.goals, data.tasks, data.milestones]);

  const { rangeStart, totalDays } = useMemo(() => {
    const today = new Date();
    if (rows.length === 0) {
      return { rangeStart: addDays(today, -7), totalDays: 60 };
    }
    const minTs = Math.min(...rows.map((r) => r.start.getTime()), today.getTime());
    const maxTs = Math.max(...rows.map((r) => r.end.getTime()), addDays(today, 30).getTime());
    const start = addDays(new Date(minTs), -7);
    const days = Math.max(45, differenceInDays(new Date(maxTs), start) + 14);
    return { rangeStart: start, totalDays: days };
  }, [rows]);

  const todayOffset = differenceInDays(new Date(), rangeStart) * dayWidth;
  const trackWidth = totalDays * dayWidth;

  const ticks = useMemo(() => {
    const list: Array<{ label: string; left: number }> = [];
    const step = zoom === "day" ? 1 : zoom === "week" ? 7 : zoom === "month" ? 14 : 30;
    for (let i = 0; i < totalDays; i += step) {
      const d = addDays(rangeStart, i);
      list.push({
        label: zoom === "quarter" ? format(d, "MMM yyyy") : format(d, "MMM d"),
        left: i * dayWidth,
      });
    }
    return list;
  }, [rangeStart, totalDays, zoom, dayWidth]);

  async function commitDrag() {
    if (!dragging || dragging.deltaDays === 0) {
      setDragging(null);
      return;
    }
    const newStart =
      dragging.mode === "move"
        ? addDays(dragging.origStart, dragging.deltaDays)
        : dragging.origStart;
    const newEnd = addDays(dragging.origEnd, dragging.deltaDays);
    const endpoint =
      dragging.entityType === "goal"
        ? `/api/projects/${data.project.id}/goals/${dragging.id}`
        : `/api/projects/${data.project.id}/tasks/${dragging.id}`;
    const body =
      dragging.entityType === "goal"
        ? { startDate: newStart.toISOString(), dueDate: newEnd.toISOString() }
        : { startDate: newStart.toISOString(), dueDate: newEnd.toISOString() };

    setDragging(null);
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      toast("Failed to reschedule item", "error");
      return;
    }
    await refresh();
    toast("Timeline schedule updated", "success");
  }

  return (
    <div
      className="p-4 sm:p-6 space-y-4 select-none"
      onMouseMove={(e) => {
        if (!dragging) return;
        const deltaDays = Math.round((e.clientX - dragging.startX) / dayWidth);
        setDragging((prev) => (prev ? { ...prev, deltaDays } : null));
      }}
      onMouseUp={() => dragging && commitDrag()}
      onMouseLeave={() => dragging && commitDrag()}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Interactive Roadmap & Gantt</h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Drag bars to reschedule or drag the right edge to resize duration. All changes sync live.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
          {(["day", "week", "month", "quarter"] as const).map((z) => (
            <button
              key={z}
              onClick={() => setZoom(z)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium capitalize cursor-pointer",
                zoom === z
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              )}
            >
              {z}
            </button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex overflow-x-auto">
          {/* Left labels column */}
          <div className="w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] z-10 sticky left-0">
            <div className="h-9 flex items-center px-3 border-b border-[var(--border)] text-[11px] font-semibold text-[var(--fg-muted)]">
              Goal / Task / Milestone
            </div>
            {rows.map((row) => (
              <div
                key={`${row.entityType}-${row.id}`}
                className="h-10 flex items-center gap-1.5 border-b border-[var(--border)] px-3 text-xs"
                style={{ paddingLeft: `${12 + row.depth * 14}px` }}
              >
                {row.entityType === "goal" ? (
                  <GitBranch className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                ) : row.entityType === "milestone" ? (
                  <Flag className="h-3 w-3 shrink-0 text-emerald-500" />
                ) : (
                  <CheckSquare className="h-3 w-3 shrink-0 text-[var(--fg-muted)]" />
                )}
                <span className="truncate flex-1 font-medium">{row.title}</span>
                {row.isBlocked && <AlertOctagon className="h-3 w-3 text-rose-500 shrink-0" />}
              </div>
            ))}
          </div>

          {/* Right scrollable timeline track */}
          <div className="relative flex-1 min-w-0">
            <div style={{ width: trackWidth }} className="relative">
              {/* Time header */}
              <div className="relative h-9 border-b border-[var(--border)] bg-[var(--surface-2)]/60">
                {ticks.map((tick, idx) => (
                  <div
                    key={idx}
                    style={{ left: tick.left }}
                    className="absolute top-0 bottom-0 border-l border-[var(--border)] px-1.5 flex items-center text-[10px] font-medium text-[var(--fg-muted)] whitespace-nowrap"
                  >
                    {tick.label}
                  </div>
                ))}
              </div>

              {/* Today marker */}
              <div
                style={{ left: todayOffset }}
                className="pointer-events-none absolute top-9 bottom-0 w-px bg-rose-500/80 z-10"
              />

              {/* Rows */}
              {rows.map((row) => {
                const isActiveDrag = dragging?.id === row.id;
                const s =
                  isActiveDrag && dragging.mode === "move"
                    ? addDays(row.start, dragging.deltaDays)
                    : row.start;
                const e = isActiveDrag
                  ? addDays(row.end, dragging.deltaDays)
                  : row.end;
                const left = differenceInDays(s, rangeStart) * dayWidth;
                const width = Math.max(
                  dayWidth,
                  (differenceInDays(e, s) + 1) * dayWidth
                );
                const overdue = isOverdue(row.end, row.status);

                return (
                  <div
                    key={`${row.entityType}-${row.id}-bar`}
                    className="relative h-10 border-b border-[var(--border)]/70"
                  >
                    {row.entityType === "milestone" ? (
                      <div
                        style={{ left }}
                        title={`${row.title} — ${format(row.start, "MMM d, yyyy")}`}
                        className="absolute top-2.5 flex items-center gap-1.5"
                      >
                        <div className="h-4.5 w-4.5 rotate-45 rounded-xs border-2 border-emerald-600 bg-emerald-500/20" />
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                          {row.title}
                        </span>
                      </div>
                    ) : (
                      <div
                        style={{ left, width }}
                        onMouseDown={(ev) => {
                          if (!canEdit) return;
                          ev.stopPropagation();
                          setDragging({
                            id: row.id,
                            entityType: row.entityType === "goal" ? "goal" : "task",
                            mode: "move",
                            startX: ev.clientX,
                            origStart: row.start,
                            origEnd: row.end,
                            deltaDays: 0,
                          });
                        }}
                        className={cn(
                          "group absolute top-2 h-6 rounded-md overflow-hidden border shadow-xs flex items-center px-2 text-[10.5px] font-medium cursor-grab active:cursor-grabbing",
                          row.entityType === "goal"
                            ? "bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]"
                            : "bg-sky-500/12 border-sky-500/35 text-sky-800 dark:text-sky-200",
                          overdue && "border-rose-500/70 bg-rose-500/12 text-rose-700 dark:text-rose-300",
                          isActiveDrag && "ring-2 ring-[var(--accent)] opacity-90"
                        )}
                      >
                        <div
                          className="absolute left-0 top-0 bottom-0 bg-current opacity-15 pointer-events-none"
                          style={{ width: `${row.progress}%` }}
                        />
                        <span className="relative truncate flex-1">
                          {row.title}
                        </span>
                        {canEdit && (
                          <div
                            onMouseDown={(ev) => {
                              ev.stopPropagation();
                              setDragging({
                                id: row.id,
                                entityType: row.entityType === "goal" ? "goal" : "task",
                                mode: "resize-end",
                                startX: ev.clientX,
                                origStart: row.start,
                                origEnd: row.end,
                                deltaDays: 0,
                              });
                            }}
                            title="Drag to resize duration"
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[var(--accent)]/40"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--fg-muted)]">
        <Badge tone="indigo">Goal bar</Badge>
        <Badge tone="sky">Task bar</Badge>
        <Badge tone="emerald">Milestone diamond</Badge>
        <Badge tone="rose">Overdue item</Badge>
        <span className="ml-auto">
          {data.taskDependencies.length} task dependencies · {data.goalRelationships.length} goal dependencies
        </span>
      </div>
    </div>
  );
}
