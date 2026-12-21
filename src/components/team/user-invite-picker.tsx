"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, UserPlus, Check, Mail, Loader2 } from "lucide-react";
import { Avatar, Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface SearchedUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  jobTitle: string;
  inWorkspace: boolean;
  inProject: boolean;
}

export function UserInvitePicker({
  workspaceId,
  projectId,
  excludeUserIds = [],
  placeholder = "Type a name or email to find users...",
  autoFocus = false,
  actionLabel = "Add",
  value,
  onChangeValue,
  onSelectUser,
  onInviteEmail,
  busyUserId,
  scope = "project",
}: {
  workspaceId?: string;
  projectId?: string;
  excludeUserIds?: string[];
  placeholder?: string;
  autoFocus?: boolean;
  actionLabel?: string;
  value?: string;
  onChangeValue?: (val: string) => void;
  onSelectUser: (user: SearchedUser) => void | Promise<void>;
  onInviteEmail?: (email: string) => void | Promise<void>;
  busyUserId?: string | null;
  scope?: "project" | "workspace";
}) {
  const [internalQuery, setInternalQuery] = useState("");
  const query = value !== undefined ? value : internalQuery;
  const setQuery = (next: string) => {
    if (onChangeValue) onChangeValue(next);
    else setInternalQuery(next);
  };

  const [results, setResults] = useState<SearchedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ q: trimmed });
        if (workspaceId) qs.set("workspaceId", workspaceId);
        if (projectId) qs.set("projectId", projectId);
        const res = await fetch(`/api/users/search?${qs.toString()}`, {
          cache: "no-store",
        });
        if (!cancelled && res.ok) {
          const json = await res.json();
          setResults(json.users ?? []);
          setActiveIndex(0);
          setOpen(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, workspaceId, projectId]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const isAlreadyAdded = (u: SearchedUser) => {
    if (excludeUserIds.includes(u.id)) return true;
    return scope === "project" ? u.inProject : u.inWorkspace;
  };

  const trimmed = query.trim();
  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  const exactEmailExists = results.some(
    (u) => u.email.toLowerCase() === trimmed.toLowerCase()
  );
  const showEmailInvite = Boolean(onInviteEmail && looksLikeEmail && !exactEmailExists);

  const selectableResults = results.filter((u) => !isAlreadyAdded(u));

  const pickUser = async (u: SearchedUser) => {
    if (isAlreadyAdded(u) || busyUserId) return;
    await onSelectUser(u);
    setQuery("");
    setResults([]);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || (results.length === 0 && !showEmailInvite)) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      const target = results[activeIndex] ?? selectableResults[0];
      if (target && !isAlreadyAdded(target)) {
        e.preventDefault();
        pickUser(target);
      } else if (showEmailInvite && onInviteEmail) {
        e.preventDefault();
        onInviteEmail(trimmed);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-subtle)]" />
        <input
          type="text"
          autoFocus={autoFocus}
          value={query}
          onFocus={() => {
            if (query.trim().length > 0) setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          aria-label={placeholder}
          aria-expanded={open && trimmed.length > 0}
          className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] pl-8 pr-8 text-[13px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] transition-colors focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
        />
        {loading && (
          <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[var(--fg-subtle)]" />
        )}
      </div>

      {open && trimmed.length > 0 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-68 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl"
        >
          {results.length === 0 && !loading && !showEmailInvite && (
            <div className="px-3 py-4 text-center text-xs text-[var(--fg-muted)]">
              No matching users found for &ldquo;{trimmed}&rdquo;.
              {onInviteEmail && (
                <span className="mt-1 block text-[11px] text-[var(--fg-subtle)]">
                  Enter a full email address to generate an invite link.
                </span>
              )}
            </div>
          )}

          {results.map((u, idx) => {
            const added = isAlreadyAdded(u);
            const busy = busyUserId === u.id;
            return (
              <button
                key={u.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                disabled={added || busy}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => pickUser(u)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                  added
                    ? "opacity-60 cursor-default"
                    : idx === activeIndex
                      ? "bg-[var(--accent-soft)] cursor-pointer"
                      : "hover:bg-[var(--surface-2)] cursor-pointer"
                )}
              >
                <Avatar name={u.name} color={u.avatarColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-[var(--fg)]">
                    {u.name}
                  </div>
                  <div className="truncate text-[11px] text-[var(--fg-muted)]">
                    {u.email}
                    {u.jobTitle ? ` · ${u.jobTitle}` : ""}
                  </div>
                </div>
                {added ? (
                  <Badge tone="emerald">
                    <Check className="h-3 w-3" /> Added
                  </Badge>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--accent)]/35 bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent)]">
                    {busy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <UserPlus className="h-3 w-3" />
                    )}
                    {actionLabel}
                  </span>
                )}
              </button>
            );
          })}

          {showEmailInvite && onInviteEmail && (
            <button
              type="button"
              onClick={async () => {
                await onInviteEmail(trimmed);
                setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-2.5 rounded-md border-t border-[var(--border)] px-2.5 py-2.5 text-left text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Invite <strong>{trimmed}</strong> via email link
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
