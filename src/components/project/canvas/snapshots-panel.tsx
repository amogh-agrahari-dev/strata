"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  History,
  Camera,
  RotateCcw,
  GitCompare,
  X,
  ShieldCheck,
} from "lucide-react";
import {
  Badge,
  Button,
  Input,
  Label,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatRelativeTime } from "@/lib/utils";

interface SnapshotMeta {
  id: string;
  boardId: string;
  name: string;
  description: string;
  isAuto: boolean;
  versionNumber: number;
  nodeCount: number;
  edgeCount: number;
  frameCount: number;
  createdAt: string;
  creatorName: string | null;
}

interface SnapshotDiff {
  nodesAdded: number;
  nodesRemoved: number;
  nodesMoved: number;
  nodesModified: number;
  edgesAdded: number;
  edgesRemoved: number;
  framesAdded: number;
  framesRemoved: number;
  details: Array<{ kind: string; change: string; id: string; label: string }>;
}

export function SnapshotsPanel({
  projectId,
  boardId,
  canEdit,
  onClose,
  onRestored,
}: {
  projectId: string;
  boardId: string;
  canEdit: boolean;
  onClose: () => void;
  onRestored: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<SnapshotMeta | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [diff, setDiff] = useState<SnapshotDiff | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/projects/${projectId}/boards/${boardId}/snapshots`
    );
    if (res.ok) {
      const json = await res.json();
      setSnapshots(json.snapshots ?? []);
    }
  }, [projectId, boardId]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSnapshot(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/boards/${boardId}/snapshots`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim(),
          }),
        }
      );
      if (!res.ok) {
        toast("Failed to capture snapshot", "error");
        return;
      }
      setName("");
      setDescription("");
      toast("Canvas snapshot saved", "success");
      await load();
    } finally {
      setCreating(false);
    }
  }

  async function restore(snap: SnapshotMeta) {
    setRestoring(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/boards/${boardId}/snapshots/${snap.id}`,
        { method: "POST" }
      );
      if (!res.ok) {
        toast("Restore failed", "error");
        return;
      }
      setConfirmRestore(null);
      toast(`Restored visual layout "${snap.name}"`, "success");
      await onRestored();
      await load();
    } finally {
      setRestoring(false);
    }
  }

  async function runCompare() {
    if (!compareA || !compareB || compareA === compareB) return;
    const res = await fetch(
      `/api/projects/${projectId}/boards/${boardId}/snapshots?compareA=${encodeURIComponent(
        compareA
      )}&compareB=${encodeURIComponent(compareB)}`
    );
    if (res.ok) {
      const json = await res.json();
      setDiff(json.diff);
    }
  }

  return (
    <aside className="flex h-full w-80 sm:w-88 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <div className="text-xs font-semibold">Canvas Snapshots</div>
            <div className="text-[10px] text-[var(--fg-muted)]">
              Visual versions (preserves live tasks/goals)
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-1 rounded hover:bg-[var(--surface-2)] cursor-pointer">
          <X className="h-4 w-4 text-[var(--fg-muted)]" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {canEdit && (
          <form
            onSubmit={saveSnapshot}
            className="space-y-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-3"
          >
            <div className="text-[11px] font-semibold flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
              Save named snapshot
            </div>
            <Input
              required
              placeholder="e.g. Architecture After Review"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Textarea
              rows={2}
              placeholder="Optional description of what changed..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Button type="submit" size="sm" className="w-full" disabled={creating}>
              {creating ? "Capturing..." : "Capture snapshot"}
            </Button>
          </form>
        )}

        {/* Compare two snapshots */}
        {snapshots.length >= 2 && (
          <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
            <div className="text-[11px] font-semibold flex items-center gap-1.5">
              <GitCompare className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
              Compare versions
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Select
                className="h-7 text-[11px]"
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
              >
                <option value="">Base...</option>
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    v{s.versionNumber} {s.name}
                  </option>
                ))}
              </Select>
              <Select
                className="h-7 text-[11px]"
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
              >
                <option value="">Target...</option>
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    v{s.versionNumber} {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="w-full h-7"
              disabled={!compareA || !compareB || compareA === compareB}
              onClick={runCompare}
            >
              Compare snapshots
            </Button>

            {diff && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--border)] text-[11px]">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="emerald">+{diff.nodesAdded} nodes</Badge>
                  <Badge tone="rose">-{diff.nodesRemoved} nodes</Badge>
                  <Badge tone="amber">{diff.nodesMoved} moved</Badge>
                  <Badge tone="sky">{diff.edgesAdded}/{diff.edgesRemoved} edges ±</Badge>
                </div>
                {diff.details.slice(0, 8).map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[var(--fg-muted)]">
                    <span className="truncate">{item.label}</span>
                    <span className="capitalize text-[10px] font-medium ml-2">
                      {item.kind} {item.change}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Snapshot timeline */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
            Version History ({snapshots.length})
          </div>
          {snapshots.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
              No snapshots yet. Save your first named checkpoint above.
            </p>
          ) : (
            snapshots.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-[var(--fg-subtle)]">
                        v{s.versionNumber}
                      </span>
                      <span className="truncate text-xs font-semibold">{s.name}</span>
                    </div>
                    {s.description && (
                      <p className="text-[11px] text-[var(--fg-muted)] mt-0.5 line-clamp-2">
                        {s.description}
                      </p>
                    )}
                  </div>
                  {s.isAuto && <Badge tone="slate">Auto</Badge>}
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--fg-subtle)] pt-1">
                  <span>
                    {s.nodeCount} nodes · {s.edgeCount} edges · {s.frameCount} frames
                  </span>
                  <span>{formatRelativeTime(s.createdAt)}</span>
                </div>
                {canEdit && (
                  <div className="pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6.5 text-[11px] w-full"
                      onClick={() => setConfirmRestore(s)}
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore this layout
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Confirmation dialog */}
      <Modal
        open={Boolean(confirmRestore)}
        onClose={() => setConfirmRestore(null)}
        title="Restore visual canvas snapshot?"
        maxWidth="440px"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Live project data is safe: restoring{" "}
              <strong>&ldquo;{confirmRestore?.name}&rdquo;</strong> only reverts node positions,
              frames, connectors, and board layout. Completed tasks, assignments, and goal
              progress will not be reverted. A safety checkpoint is created automatically.
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              autoFocus
              onClick={() => setConfirmRestore(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={restoring}
              onClick={() => confirmRestore && restore(confirmRestore)}
            >
              {restoring ? "Restoring..." : "Restore layout"}
            </Button>
          </div>
        </div>
      </Modal>
    </aside>
  );
}
