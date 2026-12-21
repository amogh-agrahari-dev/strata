"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { Avatar, Badge, Button, Label, Modal, Select } from "@/components/ui/primitives";
import { UserInvitePicker, type SearchedUser } from "@/components/team/user-invite-picker";
import { useProject } from "./project-context";
import { useToast } from "@/components/ui/toast";

interface ExplicitMember {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  jobTitle: string;
  role: string;
}

export function ProjectInviteDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data, refresh, canManage } = useProject();
  const { toast } = useToast();
  const [role, setRole] = useState<"member" | "project_manager" | "viewer" | "admin">("member");
  const [explicitMembers, setExplicitMembers] = useState<ExplicitMember[]>([]);
  const [ownerId, setOwnerId] = useState(data.project.ownerId);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    const res = await fetch(`/api/projects/${data.project.id}/members`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      setExplicitMembers(json.members ?? []);
      if (json.ownerId) setOwnerId(json.ownerId);
    }
  }, [data.project.id]);

  useEffect(() => {
    if (open) {
      loadMembers();
      setInviteUrl(null);
    }
  }, [open, loadMembers]);

  async function addExistingUser(user: SearchedUser) {
    setBusyUserId(user.id);
    try {
      const res = await fetch(`/api/projects/${data.project.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not add user", "error");
        return;
      }
      toast(`${user.name} added to project`, "success");
      await Promise.all([loadMembers(), refresh()]);
    } finally {
      setBusyUserId(null);
    }
  }

  async function inviteByEmail(email: string) {
    const res = await fetch(
      `/api/workspaces/${data.project.workspaceId}/invitations`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role, projectId: data.project.id }),
      }
    );
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not create invite link", "error");
      return;
    }
    setInviteUrl(json.inviteUrl);
    toast(`Invite link generated for ${email}`, "success");
  }

  async function removeMember(userId: string, name: string) {
    const res = await fetch(
      `/api/projects/${data.project.id}/members?userId=${encodeURIComponent(userId)}`,
      { method: "DELETE" }
    );
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not remove collaborator", "error");
      return;
    }
    toast(`${name} removed from project`, "success");
    await Promise.all([loadMembers(), refresh()]);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invite to ${data.project.name}`}
      description="Start typing a name or email to find users and click to add them right away."
      maxWidth="520px"
    >
      <div className="space-y-4">
        <div className="grid sm:grid-cols-[1fr_150px] gap-2.5 items-end">
          <div>
            <Label>Search users or enter email</Label>
            <UserInvitePicker
              autoFocus
              workspaceId={data.project.workspaceId}
              projectId={data.project.id}
              excludeUserIds={[ownerId, ...explicitMembers.map((m) => m.userId)]}
              scope="project"
              actionLabel="Add"
              busyUserId={busyUserId}
              onSelectUser={addExistingUser}
              onInviteEmail={inviteByEmail}
              placeholder="Search by name, email, or role..."
            />
          </div>
          <div>
            <Label>Role</Label>
            <Select
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
            >
              <option value="member">Member</option>
              <option value="project_manager">Project Manager</option>
              <option value="viewer">Viewer</option>
              <option value="admin">Admin</option>
            </Select>
          </div>
        </div>

        {inviteUrl && (
          <div className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)]/60 p-2 text-xs">
            <span className="flex-1 truncate font-mono text-[11px]">{inviteUrl}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(inviteUrl);
                toast("Invite link copied", "success");
              }}
            >
              <Copy className="h-3 w-3" /> Copy
            </Button>
          </div>
        )}

        <div className="space-y-2 border-t border-[var(--border)] pt-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
            Project Members ({explicitMembers.length})
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
            {explicitMembers.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--fg-muted)]">
                No explicit collaborators yet. Search above to add teammates.
              </div>
            ) : (
              explicitMembers.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-2.5 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={m.name} color={m.avatarColor} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[var(--fg)]">{m.name}</div>
                      <div className="truncate text-[10.5px] text-[var(--fg-muted)]">
                        {m.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={m.userId === ownerId ? "indigo" : "slate"}>
                      {m.role.replace("_", " ")}
                    </Badge>
                    {canManage && m.userId !== ownerId && (
                      <button
                        type="button"
                        onClick={() => removeMember(m.userId, m.name)}
                        title="Remove from project"
                        className="rounded p-1 text-[var(--fg-subtle)] hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
