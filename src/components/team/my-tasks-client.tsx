"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckSquare, AlertOctagon } from "lucide-react";
import { Badge, Card, EmptyState } from "@/components/ui/primitives";
import { STATUS_META, cn, formatShortDate } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface MyTaskRow {
  id: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  goalTitle: string | null;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  estimatedHours: number | null;
  isBlocked: boolean;
}

export function MyTasksClient() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<MyTaskRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/my-tasks", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setTasks(json.tasks ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleDone(t: MyTaskRow) {
    const next = t.status === "completed" ? "todo" : "completed";
    const res = await fetch(`/api/projects/${t.projectId}/tasks/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not update task", "error");
      return;
    }
    await load();
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">My Tasks</h1>
        <p className="text-xs text-[var(--fg-muted)] mt-0.5">
          All tasks assigned to you across accessible projects in this workspace.
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-[var(--fg-muted)]">Loading tasks...</div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No tasks assigned to you"
          description="When tasks are assigned to your account, they will appear here automatically."
        />
      ) : (
        <Card className="divide-y divide-[var(--border)]">
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={t.status === "completed"}
                  onChange={() => toggleDone(t)}
                  className="accent-emerald-500 cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/projects/${t.projectId}/tasks?taskId=${t.id}`}
                      className={cn(
                        "truncate text-[13px] font-medium hover:text-[var(--accent)]",
                        t.status === "completed" && "line-through opacity-55"
                      )}
                    >
                      {t.title}
                    </Link>
                    {t.isBlocked && (
                      <Badge tone="rose">
                        <AlertOctagon className="h-3 w-3" /> Blocked
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--fg-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: t.projectColor }}
                      />
                      {t.projectName}
                    </span>
                    {t.goalTitle && <span>· {t.goalTitle}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {t.estimatedHours && (
                  <span className="text-xs tabular-nums text-[var(--fg-muted)]">
                    {t.estimatedHours}h
                  </span>
                )}
                <Badge
                  tone={
                    (STATUS_META[t.status as keyof typeof STATUS_META]?.tone ?? "slate") as
                      | "slate"
                      | "zinc"
                      | "indigo"
                      | "amber"
                      | "emerald"
                  }
                >
                  {STATUS_META[t.status as keyof typeof STATUS_META]?.label ?? t.status}
                </Badge>
                <span className="hidden sm:inline w-20 text-right text-xs tabular-nums text-[var(--fg-muted)]">
                  {t.dueDate ? formatShortDate(t.dueDate) : "—"}
                </span>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
