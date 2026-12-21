"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MessageSquare, Send, CheckCircle2, RotateCcw } from "lucide-react";
import { Avatar, Button } from "@/components/ui/primitives";
import { formatRelativeTime } from "@/lib/utils";
import { useProject } from "./project-context";
import { useToast } from "@/components/ui/toast";

interface CommentRow {
  id: string;
  threadId: string;
  authorId: string;
  content: string;
  createdAt: string;
  authorName: string;
  authorColor: string;
}

interface ThreadRow {
  id: string;
  resolved: boolean;
  comments: CommentRow[];
}

export function CommentsThread({
  entityType,
  entityId,
}: {
  entityType: "goal" | "task" | "canvas_node" | "milestone" | "document";
  entityId: string;
}) {
  const { data, canEdit } = useProject();
  const { toast } = useToast();
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/projects/${data.project.id}/comments?entityType=${encodeURIComponent(
        entityType
      )}&entityId=${encodeURIComponent(entityId)}`
    );
    if (res.ok) {
      const json = await res.json();
      setThreads(json.threads ?? []);
    }
  }, [data.project.id, entityType, entityId]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent, threadId?: string) {
    e.preventDefault();
    if (!draft.trim()) return;
    setPosting(true);
    try {
      const res = await fetch(`/api/projects/${data.project.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          entityId,
          threadId,
          content: draft.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast(err.error || "Could not post comment", "error");
        return;
      }
      setDraft("");
      await load();
    } finally {
      setPosting(false);
    }
  }

  async function toggleResolve(thread: ThreadRow) {
    await fetch(`/api/projects/${data.project.id}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threadId: thread.id, resolved: !thread.resolved }),
    });
    await load();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
        <MessageSquare className="h-3.5 w-3.5" />
        Discussion ({threads.reduce((s, t) => s + t.comments.length, 0)})
      </div>

      {threads.length === 0 ? (
        <p className="text-xs text-[var(--fg-subtle)]">
          No comments yet. Mention teammates with <span className="font-mono">@name</span>.
        </p>
      ) : (
        <div className="space-y-2.5">
          {threads.map((thread) => (
            <div
              key={thread.id}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                  {thread.resolved ? "Resolved" : "Open thread"}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => toggleResolve(thread)}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    {thread.resolved ? (
                      <>
                        <RotateCcw className="h-3 w-3" /> Reopen
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Resolve
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {thread.comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2">
                    <Avatar name={c.authorName} color={c.authorColor} size="xs" className="mt-0.5" />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[var(--fg)]">{c.authorName}</span>
                        <span className="text-[10px] text-[var(--fg-subtle)]">
                          {formatRelativeTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-[var(--fg)]/90 leading-relaxed">
                        {c.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {canEdit && (
        <form onSubmit={(e) => submit(e, threads.find((t) => !t.resolved)?.id)} className="flex gap-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a comment... (@mention)"
            className="h-8 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs focus:outline-none focus:border-[var(--accent)]"
          />
          <Button type="submit" size="sm" disabled={posting || !draft.trim()}>
            <Send className="h-3 w-3" />
          </Button>
        </form>
      )}
    </div>
  );
}
