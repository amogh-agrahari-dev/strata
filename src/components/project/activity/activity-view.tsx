"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Avatar, Badge, Button, Card } from "@/components/ui/primitives";
import { useProject } from "../project-context";
import { formatRelativeTime } from "@/lib/utils";

interface ActivityItem {
  id: string;
  action: string;
  entityType: string;
  entityTitle: string | null;
  createdAt: string;
  actorName: string | null;
  actorColor: string | null;
}

export function ActivityView() {
  const { data } = useProject();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    async (nextOffset: number, append: boolean) => {
      const res = await fetch(
        `/api/projects/${data.project.id}/activity?limit=30&offset=${nextOffset}`
      );
      if (res.ok) {
        const json = await res.json();
        setItems((prev) =>
          append ? [...prev, ...(json.activities ?? [])] : (json.activities ?? [])
        );
        setHasMore(Boolean(json.hasMore));
        setOffset(nextOffset);
      }
    },
    [data.project.id]
  );

  useEffect(() => {
    load(0, false);
  }, [load]);

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Activity className="h-4 w-4 text-[var(--accent)]" />
        <h2 className="text-base font-semibold tracking-tight">Project Activity & Audit Trail</h2>
      </div>
      <Card className="divide-y divide-[var(--border)]">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--fg-muted)]">
            No recorded events yet.
          </div>
        ) : (
          items.map((a) => (
            <div key={a.id} className="flex items-start gap-3 px-4 py-3 text-xs">
              <Avatar
                name={a.actorName ?? "System"}
                color={a.actorColor ?? "#64748b"}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[var(--fg)]">
                    {a.actorName ?? "System"}
                  </span>
                  <span className="text-[var(--fg-muted)]">
                    {a.action.replaceAll("_", " ")}
                  </span>
                  {a.entityTitle && (
                    <span className="font-medium text-[var(--fg)]">
                      &ldquo;{a.entityTitle}&rdquo;
                    </span>
                  )}
                  <Badge tone="slate">{a.entityType}</Badge>
                </div>
                <div className="text-[11px] text-[var(--fg-subtle)] mt-0.5">
                  {formatRelativeTime(a.createdAt)}
                </div>
              </div>
            </div>
          ))
        )}
      </Card>
      {hasMore && (
        <div className="text-center">
          <Button variant="outline" size="sm" onClick={() => load(offset + 30, true)}>
            Load older events
          </Button>
        </div>
      )}
    </div>
  );
}
