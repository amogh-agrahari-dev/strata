"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UserPlus, Copy, Users, Gauge } from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  Label,
  Select,
} from "@/components/ui/primitives";
import { WorkloadView } from "@/components/project/workload/workload-view";
import { UserInvitePicker, type SearchedUser } from "@/components/team/user-invite-picker";
import { useToast } from "@/components/ui/toast";
import { cn, formatRelativeTime } from "@/lib/utils";

interface MemberRow {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  jobTitle: string;
  role: string;
  weeklyCapacityHours: number;
}

interface InvitationRow {
  id: string;
  email: string;
  role: string;
  status: string;
  token: string;
  createdAt: string;
}

export function TeamView({
  workspaceId,
  myRole,
  initialMembers,
}: {
  workspaceId: string;
  myRole: string;
  initialMembers: MemberRow[];
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"workload" | "members">("workload");
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const canAdmin = myRole === "owner" || myRole === "admin";

  const load = useCallback(async () => {
    const [mRes, iRes] = await Promise.all([
      fetch(`/api/workspaces/${workspaceId}/members`),
      fetch(`/api/workspaces/${workspaceId}/invitations`),
    ]);
    if (mRes.ok) {
      const mj = await mRes.json();
      setMembers(mj.members ?? []);
    }
    if (iRes.ok) {
      const ij = await iRes.json();
      setInvitations(ij.invitations ?? []);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function inviteByEmail(email: string) {
    setInviting(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: inviteRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not create invitation", "error");
        return;
      }
      setInviteEmail("");
      setLastInviteUrl(json.inviteUrl);
      toast("Invitation link created", "success");
      await load();
    } finally {
      setInviting(false);
    }
  }

  async function addExistingUser(user: SearchedUser) {
    setBusyUserId(user.id);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role: inviteRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not add user", "error");
        return;
      }
      setInviteEmail("");
      toast(
        json.alreadyMember
          ? `${user.name} is already in this workspace`
          : `${user.name} added to workspace`,
        "success"
      );
      await load();
    } finally {
      setBusyUserId(null);
    }
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    await inviteByEmail(inviteEmail.trim());
  }

  async function updateMember(userId: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/workspaces/${workspaceId}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...body }),
    });
    if (!res.ok) {
      toast("Failed to update member", "error");
      return;
    }
    toast("Member updated", "success");
    await load();
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="border-b border-[var(--border)] bg-[var(--surface)] px-6 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Team & Capacity</h1>
            <p className="text-xs text-[var(--fg-muted)] mt-0.5">
              Manage workspace roles, email invitations, and effort-based workload distribution.
            </p>
          </div>
          <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
            <button
              onClick={() => setTab("workload")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium cursor-pointer",
                tab === "workload"
                  ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                  : "text-[var(--fg-muted)]"
              )}
            >
              <Gauge className="h-3.5 w-3.5" /> Workload & Capacity
            </button>
            <button
              onClick={() => setTab("members")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium cursor-pointer",
                tab === "members"
                  ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                  : "text-[var(--fg-muted)]"
              )}
            >
              <Users className="h-3.5 w-3.5" /> Members ({members.length})
            </button>
          </div>
        </div>
      </div>

      {tab === "workload" ? (
        <WorkloadView />
      ) : (
        <div className="p-4 sm:p-6 space-y-6 max-w-5xl">
          {canAdmin && (
            <Card className="p-4 space-y-3">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <UserPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                Invite a team member
              </div>
              <form onSubmit={sendInvite} className="grid sm:grid-cols-[1fr_180px_auto] gap-2.5 items-start">
                <UserInvitePicker
                  workspaceId={workspaceId}
                  excludeUserIds={members.map((m) => m.id)}
                  scope="workspace"
                  value={inviteEmail}
                  onChangeValue={setInviteEmail}
                  busyUserId={busyUserId}
                  onSelectUser={addExistingUser}
                  onInviteEmail={inviteByEmail}
                  placeholder="Type a name or email to add or invite..."
                />
                <Select className="h-9" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                  <option value="admin">Admin</option>
                  <option value="project_manager">Project Manager</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </Select>
                <Button
                  type="submit"
                  className="h-9"
                  disabled={inviting || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())}
                >
                  {inviting ? "Creating..." : "Invite link"}
                </Button>
              </form>
              {lastInviteUrl && (
                <div className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)]/60 p-2 text-xs">
                  <span className="flex-1 truncate font-mono text-[11px]">
                    {lastInviteUrl}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(lastInviteUrl);
                      toast("Invite link copied", "success");
                    }}
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </Button>
                </div>
              )}
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Workspace members">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Job title</th>
                    <th>Role</th>
                    <th>Weekly capacity (h)</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={m.name} color={m.avatarColor} size="sm" />
                          <div>
                            <div className="font-medium text-[var(--fg)]">{m.name}</div>
                            <div className="text-[11px] text-[var(--fg-muted)]">{m.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="text-xs text-[var(--fg-muted)]">{m.jobTitle}</td>
                      <td>
                        {canAdmin && m.role !== "owner" ? (
                          <Select
                            className="h-7 w-36 text-xs"
                            value={m.role}
                            onChange={(e) => updateMember(m.id, { role: e.target.value })}
                          >
                            <option value="admin">Admin</option>
                            <option value="project_manager">Project Manager</option>
                            <option value="member">Member</option>
                            <option value="viewer">Viewer</option>
                          </Select>
                        ) : (
                          <Badge tone="indigo">{m.role.replace("_", " ")}</Badge>
                        )}
                      </td>
                      <td>
                        {canAdmin ? (
                          <Input
                            type="number"
                            min={1}
                            max={100}
                            className="h-7 w-20 text-xs tabular-nums"
                            defaultValue={m.weeklyCapacityHours}
                            onBlur={(e) =>
                              updateMember(m.id, {
                                weeklyCapacityHours: Number(e.target.value) || 40,
                              })
                            }
                          />
                        ) : (
                          <span className="tabular-nums">{m.weeklyCapacityHours}h / wk</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {invitations.length > 0 && (
            <Card className="p-4 space-y-2.5">
              <Label className="text-xs font-semibold">Pending & Past Invitations</Label>
              <div className="divide-y divide-[var(--border)]">
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium">{inv.email}</span>
                      <span className="ml-2 text-[var(--fg-muted)] capitalize">
                        {inv.role.replace("_", " ")} · {formatRelativeTime(inv.createdAt)}
                      </span>
                    </div>
                    <Badge
                      tone={
                        inv.status === "accepted"
                          ? "emerald"
                          : inv.status === "pending"
                            ? "amber"
                            : "slate"
                      }
                    >
                      {inv.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
