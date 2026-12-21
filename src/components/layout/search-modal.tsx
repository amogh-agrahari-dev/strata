"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  FolderKanban,
  Target,
  CheckSquare,
  FileText,
  MessageSquare,
  Users,
  X,
} from "lucide-react";
import { useUIStore } from "@/store/ui-store";
import { StatusPill, StudioAvatar } from "@/components/ui/studio";

interface SearchResults {
  projects: Array<{ id: string; name: string; category: string; coverColor: string; computedProgress: number }>;
  goals: Array<{ id: string; projectId: string; projectName: string; title: string; status: string; computedProgress: number }>;
  tasks: Array<{ id: string; projectId: string; projectName: string; title: string; status: string; priority: string }>;
  documents: Array<{ id: string; projectId: string; projectName: string; name: string; category: string }>;
  comments: Array<{ id: string; projectId: string; projectName: string; content: string }>;
  members: Array<{ id: string; name: string; email: string; avatarColor: string; jobTitle: string }>;
}

export function SearchModal({ workspaceId }: { workspaceId: string }) {
  const { searchOpen, setSearchOpen } = useUIStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      } else if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!searchOpen || !query.trim()) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query.trim())}&workspaceId=${encodeURIComponent(workspaceId)}`
        );
        if (res.ok) setResults(await res.json());
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [query, searchOpen, workspaceId]);

  if (!searchOpen) return null;

  const go = (url: string) => {
    setSearchOpen(false);
    setQuery("");
    router.push(url);
  };

  const hasResults =
    results &&
    (results.projects.length ||
      results.goals.length ||
      results.tasks.length ||
      results.documents.length ||
      results.comments.length ||
      results.members.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#14161F]/45 pt-[12vh] px-4"
      onClick={() => setSearchOpen(false)}
    >
      <div
        role="dialog"
        aria-label="Global search"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-[10px] border border-[var(--st-border)] bg-[var(--st-surface)] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--st-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--st-fg-subtle)] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects, goals, tasks, documents, comments, teammates..."
            className="flex-1 bg-transparent text-[14px] text-[var(--st-fg)] placeholder:text-[var(--st-fg-subtle)] focus:outline-none"
          />
          <kbd className="hidden sm:inline-block rounded-[4px] border border-[var(--st-border)] bg-[var(--st-page)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--st-fg-muted)]">
            ESC
          </kbd>
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="rounded-[6px] p-1 text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-3 py-8 text-center text-[13px] text-[var(--st-fg-muted)]">
              Type to search across your entire workspace.
            </div>
          ) : loading ? (
            <div className="px-3 py-8 text-center text-[13px] text-[var(--st-fg-muted)]">
              Searching...
            </div>
          ) : !hasResults ? (
            <div className="px-3 py-8 text-center text-[13px] text-[var(--st-fg-muted)]">
              No matches found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-3 p-1">
              {results.projects.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                    Projects
                  </div>
                  {results.projects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => go(`/projects/${p.id}/canvas`)}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--st-surface-2)] cursor-pointer"
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-white"
                        style={{ backgroundColor: p.coverColor }}
                      >
                        <FolderKanban className="h-3.5 w-3.5" />
                      </span>
                      <span className="flex-1 truncate font-medium text-[var(--st-fg)]">{p.name}</span>
                      <span className="text-[12px] text-[var(--st-fg-muted)] tabular-nums">
                        {p.computedProgress}%
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.goals.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                    Goals
                  </div>
                  {results.goals.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => go(`/projects/${g.projectId}/goals?goalId=${g.id}`)}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--st-surface-2)] cursor-pointer"
                    >
                      <Target className="h-4 w-4 text-[var(--st-accent)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--st-fg)]">{g.title}</div>
                        <div className="text-[11px] text-[var(--st-fg-muted)]">{g.projectName}</div>
                      </div>
                      <span className="text-[12px] font-medium tabular-nums text-[var(--st-fg-muted)]">
                        {g.computedProgress}%
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.tasks.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                    Tasks
                  </div>
                  {results.tasks.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => go(`/projects/${t.projectId}/tasks?taskId=${t.id}`)}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--st-surface-2)] cursor-pointer"
                    >
                      <CheckSquare className="h-4 w-4 text-[var(--st-green)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--st-fg)]">{t.title}</div>
                        <div className="text-[11px] text-[var(--st-fg-muted)]">{t.projectName}</div>
                      </div>
                      <StatusPill status={t.status} />
                    </button>
                  ))}
                </div>
              )}

              {results.documents.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                    Documents
                  </div>
                  {results.documents.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => go(`/projects/${d.projectId}/documents`)}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--st-surface-2)] cursor-pointer"
                    >
                      <FileText className="h-4 w-4 text-[var(--st-violet)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--st-fg)]">{d.name}</div>
                        <div className="text-[11px] text-[var(--st-fg-muted)]">{d.projectName}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results.comments.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                    Comments
                  </div>
                  {results.comments.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => go(`/projects/${c.projectId}/activity`)}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--st-surface-2)] cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4 text-[var(--st-amber)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[var(--st-fg)]">{c.content}</div>
                        <div className="text-[11px] text-[var(--st-fg-muted)]">{c.projectName}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results.members.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                    Team Members
                  </div>
                  {results.members.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => go("/team")}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--st-surface-2)] cursor-pointer"
                    >
                      <StudioAvatar name={m.name} color={m.avatarColor} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--st-fg)]">{m.name}</div>
                        <div className="text-[11px] text-[var(--st-fg-muted)]">
                          {m.jobTitle} · {m.email}
                        </div>
                      </div>
                      <Users className="h-3.5 w-3.5 text-[var(--st-fg-subtle)]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
